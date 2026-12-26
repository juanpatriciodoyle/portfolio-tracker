import { useTranslation } from '../../i18n/useTranslation';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { CreateBillingRecordRequest, CreateFixedCostRequest, LivingPhaseDto } from '../../contracts';
import { useDocumentExtraction } from '../../hooks/useDocumentExtraction';
import type { MutationResult } from '../../lib/apiErrors';
import { defaultExpensePhase } from '../../lib/phaseRouting';
import Modal from '../Modal';
import type { BillFormContext } from './billForm';
import { describeDocumentFailure } from './describeDocument';
import { blankFields, DOCUMENT_FIELD_COUNT } from './documentForm';
import { emptyExpenseForm, expenseFormFromDraft } from './expenseForm';
import ExpenseSteps, { type ExpenseStepsProps } from './ExpenseSteps';

interface ExpenseWizardProps {
  /** Every home: a bill goes to the one its days fall in. */
  phases: readonly LivingPhaseDto[];
  context: BillFormContext;
  /** PDFs already chosen elsewhere (such as a home's bills): the wizard opens straight on the first one. */
  initialFiles?: readonly File[];
  /** The home a PDF is suggested for when its days point nowhere. */
  openedFromPhaseId?: string;
  /** A bill that arrived, with the days it covers. */
  onSubmitReceipt: (input: CreateBillingRecordRequest) => Promise<MutationResult<unknown>>;
  /** What something costs every so often, with no days. */
  onSubmitRate: (phase: LivingPhaseDto, input: CreateFixedCostRequest) => Promise<MutationResult<unknown>>;
  onClose: () => void;
}

/** Gives the preview a browser-held copy of the file, released when the element goes or the file changes. */
function usePreviewRef(file: File) {
  return useCallback(
    (preview: HTMLObjectElement | null) => {
      if (!preview) return;
      const url = URL.createObjectURL(file);
      preview.setAttribute('data', url);
      return () => URL.revokeObjectURL(url);
    },
    [file]
  );
}

/** In place of the preview where the browser cannot draw a PDF: what was read from it, and a way to pick a different file. */
function NoPreview({ read, onReplace }: { read: number; onReplace: (file: File) => void }) {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const total = DOCUMENT_FIELD_COUNT;

  return (
    <div className="document-review__notice">
      <p>{read === total ? t('pdf.noPreviewAll', { total }) : t('pdf.noPreview', { read, total })}</p>
      <button type="button" className="btn-secondary-cancel" onClick={() => input.current?.click()}>
        {t('pdf.chooseAnother')}
      </button>
      <input
        ref={input}
        type="file"
        accept="application/pdf"
        className="visually-hidden"
        tabIndex={-1}
        aria-label={t('pdf.chooseAnother')}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onReplace(file);
        }}
      />
    </div>
  );
}

/**
 * A stage with no field to type in. The focus is taken here (on its first button if it has one), since the stage before it
 * is gone and Escape is only heard from inside the dialog.
 */
function Status({ children }: { children: ReactNode }) {
  const node = useRef<HTMLDivElement>(null);
  useEffect(() => {
    (node.current?.querySelector('button') ?? node.current)?.focus({ preventScroll: true });
  }, []);
  return (
    <div ref={node} className="expense-flow__status" tabIndex={-1}>
      {children}
    </div>
  );
}

type PdfBillProps = Pick<ExpenseStepsProps, 'phases' | 'context' | 'onSubmitReceipt' | 'onSubmitRate' | 'onClose'> & {
  file: File;
  /** Swaps this PDF for another, which is read in its place. */
  onReplace: (file: File) => void;
  openedFromPhaseId: string;
  title: string;
  progress: string | undefined;
  hasNext: boolean;
  /** The bill was logged, or skipped: on to the next PDF, or done. */
  onNext: () => void;
};

/** One PDF: it is read, then the same questions are asked with its answers filled in and its pages beside them. */
function PdfBill({ file, onReplace, phases, context, openedFromPhaseId, title, progress, hasNext, onNext, onSubmitReceipt, onSubmitRate, onClose }: PdfBillProps) {
  const words = useTranslation();
  const { t } = words;
  const previewRef = usePreviewRef(file);
  const extraction = useDocumentExtraction(file, openedFromPhaseId);
  const result = extraction.result;
  const suggested = phases.find((phase) => phase.id === result?.suggestedPhaseId) ?? phases.find((phase) => phase.id === openedFromPhaseId) ?? phases[0];
  const [phaseId, setPhaseId] = useState<string | null>(null);
  const phase = phases.find((candidate) => candidate.id === (phaseId ?? suggested.id)) ?? suggested;

  if (extraction.status === 'reading') {
    return (
      <Status key="reading">
        <p className="document-review__notice" role="status">
          {t('pdf.reading')}
        </p>
        {progress && <p className="document-review__progress">{progress}</p>}
      </Status>
    );
  }

  if (extraction.status === 'failed' || !result) {
    return (
      <Status key="failed">
        <p className="form-error-text" role="alert">
          {extraction.failure ? describeDocumentFailure(extraction.failure, words) : t('pdf.couldNotRead')}
        </p>
        <div className="cost-editor__actions">
          <button type="button" className="btn-primary-apply" onClick={extraction.retry}>
            {t('common.tryAgain')}
          </button>
          {hasNext && (
            <button type="button" className="btn-secondary-cancel" onClick={onNext}>
              {t('expense.skip')}
            </button>
          )}
          <button type="button" className="btn-secondary-cancel" onClick={onClose}>
            {t('common.close')}
          </button>
        </div>
      </Status>
    );
  }

  const { draft, textFound } = result;
  const currencyDiffers = draft.currency !== null && draft.currency !== phase.currency;

  return (
    <ExpenseSteps
      // Each PDF starts with its own answers.
      key={file.name + file.size + file.lastModified}
      initial={expenseFormFromDraft(draft, phase.currency, { ...context, countryCode: phase.countryCode })}
      blanks={blankFields(draft)}
      phases={phases}
      context={{ ...context, countryCode: phase.countryCode }}
      chosenPhaseId={phases.length > 1 ? phase.id : null}
      title={title}
      progress={progress}
      onSkip={hasNext ? onNext : undefined}
      preview={
        <object ref={previewRef} className="document-review__preview" type="application/pdf" aria-label={t('pdf.preview')}>
          <NoPreview read={DOCUMENT_FIELD_COUNT - blankFields(draft).length} onReplace={onReplace} />
        </object>
      }
      notices={
        <>
          {!textFound && (
            <p className="document-review__notice" role="status">
              {t('pdf.noText')}
            </p>
          )}
          {phases.length > 1 && (
            <div className="form-group">
              <label className="form-label" htmlFor="expense-wizard-phase">
                {t('pdf.whichHome')}
              </label>
              <select id="expense-wizard-phase" className="form-input" value={phase.id} onChange={(event) => setPhaseId(event.target.value)}>
                {phases.map((candidate) => (
                  <option key={candidate.id} value={candidate.id}>
                    {candidate.name} ({candidate.currency})
                  </option>
                ))}
              </select>
            </div>
          )}
          {currencyDiffers && (
            <p className="document-review__notice is-warning" role="alert">
              {t('pdf.currencyDiffers', { billCurrency: draft.currency ?? '', phase: phase.name, phaseCurrency: phase.currency })}
            </p>
          )}
        </>
      }
      onSubmitReceipt={onSubmitReceipt}
      onSubmitRate={onSubmitRate}
      onSaved={onNext}
      onClose={onClose}
    />
  );
}

/**
 * The one way to add an expense. It starts by asking how (drop PDFs, or type it in) and then asks a few plain
 * questions, one step at a time. How it is stored (a bill that arrived, or what something costs every so often)
 * follows from the answers. It is one dialog from the first question to the last PDF: only what is inside it changes,
 * so the page behind never shows between stages.
 */
export default function ExpenseWizard({ phases, context, initialFiles = [], openedFromPhaseId, onSubmitReceipt, onSubmitRate, onClose }: ExpenseWizardProps) {
  const { t } = useTranslation();
  const [files, setFiles] = useState<readonly File[]>(initialFiles);
  const [index, setIndex] = useState(0);
  const fallbackPhase = defaultExpensePhase(phases, context.today ?? '') ?? phases[0];
  const fromPdfs = files.length > 0;
  const file = files[index];
  const hasNext = index < files.length - 1;
  const title = !fromPdfs ? t('bill.addExpense') : files.length > 1 ? t('pdf.titleMany') : t('pdf.titleOne');
  const progress = files.length > 1 ? t('pdf.progress', { n: index + 1, total: files.length, name: file.name }) : undefined;

  return (
    // Wide from the moment a PDF is being read, so the window does not widen again when its pages appear.
    <Modal label={progress ? `${title} · ${progress}` : title} onClose={onClose} wide={fromPdfs} steady>
      <div className="expense-flow">
        {fromPdfs ? (
          <PdfBill
            // Each file starts over, a replacement too.
            key={`${index}:${file.name}:${file.size}:${file.lastModified}`}
            file={file}
            onReplace={(replacement) => setFiles(files.map((current, position) => (position === index ? replacement : current)))}
            phases={phases}
            context={context}
            openedFromPhaseId={openedFromPhaseId ?? fallbackPhase.id}
            title={title}
            progress={progress}
            hasNext={hasNext}
            onNext={() => (hasNext ? setIndex(index + 1) : onClose())}
            onSubmitReceipt={onSubmitReceipt}
            onSubmitRate={onSubmitRate}
            onClose={onClose}
          />
        ) : (
          <ExpenseSteps initial={emptyExpenseForm()} phases={phases} context={context} onFiles={setFiles} onSubmitReceipt={onSubmitReceipt} onSubmitRate={onSubmitRate} onSaved={onClose} onClose={onClose} />
        )}
      </div>
    </Modal>
  );
}
