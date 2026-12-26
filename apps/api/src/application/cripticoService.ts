import type { Criptico } from '../contracts/criptico';
import { cripticoDay } from '../contracts/criptico';
import type { CalendarDate } from '../contracts/vocabulary';
import type { CripticoSource } from './ports';

/** Without today's clue the sites are asked again, but no oftener than this. */
export const RECHECK_MS = 60 * 60 * 1000;

interface Kept {
  readonly day: CalendarDate;
  readonly at: number;
  readonly clues: readonly Criptico[];
}

/**
 * The day's cryptic clue, the same for everyone. The sites are asked one at a time, in order, and only until one
 * answers; what it gave is kept, so however many are playing they are asked about once a day.
 */
export class CripticoService {
  private kept: Kept | null = null;
  private asking: Promise<Kept> | null = null;

  constructor(
    private readonly sources: readonly CripticoSource[],
    private readonly now: () => Date,
    private readonly onUnread: (source: string, error: unknown) => void = () => undefined
  ) {}

  /** The newest clue that is not among `done`, or null when there is none to give. */
  async next(done: ReadonlySet<string>): Promise<Criptico | null> {
    const { clues } = await this.current();
    return clues.find((clue) => !done.has(clue.id)) ?? null;
  }

  private current(): Promise<Kept> {
    const at = this.now().getTime();
    const day = cripticoDay(new Date(at));
    const kept = this.kept;
    if (kept && kept.day === day && (kept.clues[0]?.day === day || at - kept.at < RECHECK_MS)) return Promise.resolve(kept);
    // Those who come while it is being asked wait for the same answer.
    this.asking ??= this.ask(day, at).finally(() => {
      this.asking = null;
    });
    return this.asking;
  }

  private async ask(day: CalendarDate, at: number): Promise<Kept> {
    for (const source of this.sources) {
      try {
        const clues = await source.recent(day);
        if (clues.length === 0) continue;
        return (this.kept = { day, at, clues });
      } catch (error) {
        this.onUnread(source.name, error);
      }
    }
    // Nobody answered: what was had before still serves.
    return (this.kept = { day, at, clues: this.kept?.clues ?? [] });
  }
}
