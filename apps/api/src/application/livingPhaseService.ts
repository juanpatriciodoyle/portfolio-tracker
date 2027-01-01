import { randomUUID } from 'crypto';
import type {
  CalendarDate,
  CreateFixedCostRequest,
  CreateLivingPhaseRequest,
  LivingPhaseDto,
  PhaseComparisonResponse,
  TimelineResponse,
  UpdateFixedCostRequest,
  UpdateLivingPhaseRequest,
} from '../contracts';
import { MAX_HOMES_PER_ACCOUNT } from '../domain/accountLimits';
import { AccountLimitError, PhaseOverlapError } from '../domain/errors';
import {
  buildTimeline,
  createFixedCost,
  createLivingPhase,
  findConflicts,
  findOverlaps,
  phaseSnapshot,
  type LivingPhase,
} from '../domain/livingPhase';
import { streamsFromLegacyIncome } from '../domain/income';
import { inCurrency } from '../domain/phaseComparison';
import type { BilledCostReader } from './billedCosts';
import { ResourceNotFoundError } from './errors';
import { PayloadVault } from './payloadVault';
import type { CipherContext, FieldCipher, FxRateProvider, LivingPhaseRepository, StoredLivingPhase } from './ports';
import { costPayloadSchema, phasePayloadSchema, type CostPayload, type PhasePayload, type StoredPhasePayload } from './storedPayloads';

const phaseContext = (userId: string, phaseId: string): CipherContext => ({ table: 'LivingPhase', rowId: phaseId, userId });

/** The income streams of a stored phase; one saved before streams existed is rewritten as streams paying the same every day. */
function incomeStreamsOf(stored: Pick<StoredLivingPhase, 'startDate' | 'endDate'>, payload: StoredPhasePayload): PhasePayload['incomeStreams'] {
  return (
    payload.incomeStreams ??
    streamsFromLegacyIncome({ baseMinor: payload.monthlyIncomeMinor ?? 0, changes: payload.incomeChanges, startDate: stored.startDate, endDate: stored.endDate })
  );
}

/** What is sealed for a new cost: the optional fields are stored as null. */
const newCostPayload = ({ label, amountMinor, notes, endDate }: CreateFixedCostRequest): CostPayload => ({
  label: label ?? null,
  amountMinor,
  notes: notes ?? null,
  endDate: endDate ?? null,
});

const costContext = (userId: string, costId: string): CipherContext => ({ table: 'FixedCostItem', rowId: costId, userId });

export interface LivingPhaseServiceDeps {
  readonly repository: LivingPhaseRepository;
  readonly cipher: FieldCipher;
  /** Ids are made here (not by the database) because they are bound into each ciphertext. */
  readonly newId?: () => string;
  /** Without it, phases in different currencies cannot be compared. */
  readonly fx?: FxRateProvider;
  /** Where bills are read from, so received bills can move a phase's monthly costs. Without it only declared costs count. */
  readonly billedCosts?: BilledCostReader;
}

export interface LoadedPhase {
  readonly dto: LivingPhaseDto;
  readonly phase: LivingPhase;
}

/**
 * Orchestrates living phases: decrypts what is stored, hands the maths to the domain, and keeps
 * everything personal sealed on the way back in. Commands answer with ids only; queries return data.
 */
export class LivingPhaseService {
  private readonly repository: LivingPhaseRepository;
  private readonly vault: PayloadVault;
  private readonly newId: () => string;
  private readonly fx?: FxRateProvider;
  private readonly billedCosts?: BilledCostReader;

  constructor({ repository, cipher, newId = () => randomUUID(), fx, billedCosts }: LivingPhaseServiceDeps) {
    this.repository = repository;
    this.fx = fx;
    this.billedCosts = billedCosts;
    this.vault = new PayloadVault(cipher);
    this.newId = newId;
  }

  // ---- queries -------------------------------------------------------------------------------

  async listPhases(userId: string): Promise<LivingPhaseDto[]> {
    return (await this.loadPhases(userId)).map(({ dto }) => dto);
  }

  async timeline(userId: string, asOf: CalendarDate): Promise<TimelineResponse> {
    const loaded = await this.loadPhases(userId);
    const entries = buildTimeline(loaded.map(({ phase }) => phase), asOf).map((entry) => {
      const { dto } = loaded.find(({ phase }) => phase.id === entry.phaseId)!;
      return { ...entry, name: dto.name, city: dto.city, countryCode: dto.countryCode };
    });
    return { asOf, entries };
  }

  /**
   * The monthly figures of the chosen homes, earliest first, all in the most recent one's currency. Homes in other
   * currencies are converted with the rates of `asOf`; unless every one of them can be, none is compared.
   */
  async compare(userId: string, phaseIds: readonly string[], asOf: CalendarDate): Promise<PhaseComparisonResponse> {
    const loaded = await this.loadPhases(userId);
    const chosen = phaseIds
      .map((phaseId) => {
        const found = loaded.find(({ phase }) => phase.id === phaseId);
        if (!found) throw new ResourceNotFoundError('living phase');
        return found.phase;
      })
      .sort((a, b) => a.startDate.localeCompare(b.startDate));

    const currencies = [...new Set(chosen.map((phase) => phase.currency))];
    const currency = chosen[chosen.length - 1].currency;
    const quote = currencies.length > 1 ? await this.fx?.ratesFor(currencies, asOf).catch(() => undefined) : undefined;

    const figures = chosen.map((phase) => inCurrency(phaseSnapshot(phase, asOf), currency, quote?.rates));
    if (!figures.every((home) => home !== null)) return { comparable: false, reason: 'FX_REQUIRED', currencies };

    return {
      comparable: true,
      currency,
      homes: figures.map((home, index) => ({
        phaseId: chosen[index].id,
        monthlyIncomeMinor: home.monthlyIncomeMinor,
        monthlyFixedCostsMinor: home.monthlyFixedCostsMinor,
        savingsCapacityMinor: home.savingsCapacityMinor,
        fixedCostsByCategoryMinor: home.fixedCostsByCategoryMinor,
      })),
      rateSources: currencies.flatMap((code) => {
        const source = quote?.sources[code];
        return source ? [{ currency: code, source }] : [];
      }),
    };
  }

  // ---- commands ------------------------------------------------------------------------------

  async createPhase(userId: string, request: CreateLivingPhaseRequest): Promise<{ id: string }> {
    const [stored] = await this.prepareNewPhases(userId, [request]);
    await this.repository.createMany(userId, [stored]);
    return { id: stored.id };
  }

  /** Saves a whole history at once: validated as a set, stored all-or-nothing. */
  async backfillPhases(userId: string, requests: readonly CreateLivingPhaseRequest[]): Promise<{ ids: string[] }> {
    const stored = await this.prepareNewPhases(userId, requests);
    await this.repository.createMany(userId, stored);
    return { ids: stored.map(({ id }) => id) };
  }

  async updatePhase(userId: string, phaseId: string, change: UpdateLivingPhaseRequest): Promise<void> {
    const all = await this.repository.list(userId);
    const stored = all.find(({ id }) => id === phaseId);
    if (!stored) throw new ResourceNotFoundError('living phase');

    const current = this.vault.open(phasePayloadSchema, stored.payload, phaseContext(userId, phaseId));
    const payload: PhasePayload = {
      name: change.name ?? current.name,
      city: change.city ?? current.city,
      address: change.address === undefined ? current.address : change.address,
      incomeStreams: change.incomeStreams ?? incomeStreamsOf(stored, current),
      notes: change.notes === undefined ? current.notes : change.notes,
    };
    const columns = {
      startDate: change.startDate ?? stored.startDate,
      endDate: change.endDate === undefined ? stored.endDate : change.endDate,
      currency: change.currency ?? stored.currency,
      countryCode: change.countryCode ?? stored.countryCode,
      tenure: change.tenure ?? stored.tenure,
    };

    createLivingPhase({ id: phaseId, ...columns, incomeStreams: payload.incomeStreams, fixedCosts: [] });
    const conflicts = findConflicts({ id: phaseId, startDate: columns.startDate, endDate: columns.endDate }, all);
    if (conflicts.length > 0) throw new PhaseOverlapError(conflicts);

    const updated = await this.repository.update(userId, phaseId, {
      ...columns,
      payload: this.vault.seal(payload, phaseContext(userId, phaseId)),
    });
    if (!updated) throw new ResourceNotFoundError('living phase');
  }

  async deletePhase(userId: string, phaseId: string): Promise<void> {
    if (!(await this.repository.delete(userId, phaseId))) throw new ResourceNotFoundError('living phase');
  }

  async addFixedCost(userId: string, phaseId: string, request: CreateFixedCostRequest): Promise<{ id: string }> {
    const id = this.newId();
    createFixedCost({ id, category: request.category, cadence: request.cadence, amountMinor: request.amountMinor });
    const added = await this.repository.addFixedCost(userId, phaseId, {
      id,
      category: request.category,
      cadence: request.cadence,
      payload: this.vault.seal(newCostPayload(request), costContext(userId, id)),
    });
    if (!added) throw new ResourceNotFoundError('living phase');
    return { id };
  }

  async updateFixedCost(userId: string, phaseId: string, costId: string, change: UpdateFixedCostRequest): Promise<void> {
    const stored = await this.repository.find(userId, phaseId);
    if (!stored) throw new ResourceNotFoundError('living phase');
    const existing = stored.fixedCosts.find(({ id }) => id === costId);
    if (!existing) throw new ResourceNotFoundError('fixed cost');

    const current = this.vault.open(costPayloadSchema, existing.payload, costContext(userId, costId));
    const payload: CostPayload = {
      label: change.label === undefined ? current.label : change.label,
      amountMinor: change.amountMinor ?? current.amountMinor,
      notes: change.notes === undefined ? current.notes : change.notes,
      endDate: change.endDate === undefined ? current.endDate : change.endDate,
    };
    const category = change.category ?? existing.category;
    const cadence = change.cadence ?? existing.cadence;
    createFixedCost({ id: costId, category, cadence, amountMinor: payload.amountMinor });

    const updated = await this.repository.updateFixedCost(userId, phaseId, costId, {
      category,
      cadence,
      payload: this.vault.seal(payload, costContext(userId, costId)),
    });
    if (!updated) throw new ResourceNotFoundError('fixed cost');
  }

  async deleteFixedCost(userId: string, phaseId: string, costId: string): Promise<void> {
    if (!(await this.repository.deleteFixedCost(userId, phaseId, costId))) {
      throw new ResourceNotFoundError('fixed cost');
    }
  }

  // ---- internals -----------------------------------------------------------------------------

  /** Every phase of the person, decrypted: the display form and the domain form. */
  async loadPhases(userId: string): Promise<LoadedPhase[]> {
    const [stored, bills] = await Promise.all([this.repository.list(userId), this.billedCosts?.byPhase(userId)]);
    return stored.map((row) => {
      const dto = this.toDto(userId, row);
      const phase = createLivingPhase({
        id: dto.id,
        startDate: dto.startDate,
        endDate: dto.endDate,
        currency: dto.currency,
        incomeStreams: dto.incomeStreams,
        fixedCosts: dto.fixedCosts.map(({ id, category, cadence, amountMinor, label, endDate }) => ({ id, category, cadence, amountMinor, label, endDate })),
        bills: bills?.get(dto.id) ?? [],
      });
      return { dto, phase };
    });
  }

  private toDto(userId: string, stored: StoredLivingPhase): LivingPhaseDto {
    const payload = this.vault.open(phasePayloadSchema, stored.payload, phaseContext(userId, stored.id));
    return {
      id: stored.id,
      name: payload.name,
      city: payload.city,
      address: payload.address,
      countryCode: stored.countryCode,
      tenure: stored.tenure,
      startDate: stored.startDate,
      endDate: stored.endDate,
      currency: stored.currency,
      incomeStreams: incomeStreamsOf(stored, payload),
      notes: payload.notes,
      fixedCosts: stored.fixedCosts.map((cost) => {
        const sealed = this.vault.open(costPayloadSchema, cost.payload, costContext(userId, cost.id));
        return {
          id: cost.id,
          category: cost.category,
          cadence: cost.cadence,
          amountMinor: sealed.amountMinor,
          label: sealed.label,
          notes: sealed.notes,
          endDate: sealed.endDate,
        };
      }),
    };
  }

  /** Checks the new phases against each other and against what exists, then seals them for storage. */
  private async prepareNewPhases(userId: string, requests: readonly CreateLivingPhaseRequest[]): Promise<StoredLivingPhase[]> {
    const existing = await this.repository.list(userId);
    if (existing.length + requests.length > MAX_HOMES_PER_ACCOUNT) throw new AccountLimitError(MAX_HOMES_PER_ACCOUNT, 'homes');
    const drafts = requests.map((request) => ({
      request,
      id: this.newId(),
      costs: request.fixedCosts.map((cost) => ({ ...cost, id: this.newId() })),
    }));

    const phases = drafts.map(({ request, id, costs }) =>
      createLivingPhase({
        id,
        startDate: request.startDate,
        endDate: request.endDate,
        currency: request.currency,
        incomeStreams: request.incomeStreams,
        fixedCosts: costs.map(({ id: costId, category, cadence, amountMinor }) => ({ id: costId, category, cadence, amountMinor })),
      })
    );

    const conflicts = new Set<string>();
    for (const phase of phases) findConflicts(phase, existing).forEach((id) => conflicts.add(id));
    for (const [first, second] of findOverlaps(phases)) {
      conflicts.add(first);
      conflicts.add(second);
    }
    if (conflicts.size > 0) throw new PhaseOverlapError([...conflicts]);

    return drafts.map(({ request, id, costs }) => ({
      id,
      startDate: request.startDate,
      endDate: request.endDate,
      currency: request.currency,
      countryCode: request.countryCode,
      tenure: request.tenure,
      payload: this.vault.seal(
        {
          name: request.name,
          city: request.city,
          address: request.address ?? null,
          incomeStreams: request.incomeStreams,
          notes: request.notes ?? null,
        } satisfies PhasePayload,
        phaseContext(userId, id)
      ),
      fixedCosts: costs.map((cost) => ({
        id: cost.id,
        category: cost.category,
        cadence: cost.cadence,
        payload: this.vault.seal(newCostPayload(cost), costContext(userId, cost.id)),
      })),
    }));
  }
}
