import { X } from 'lucide-react';
import { useIsPresent, useReducedMotion } from 'motion/react';
import * as m from 'motion/react-m';
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from '../i18n/useTranslation';
import { LEAVE } from '../lib/motionTokens';
import './wizard/dialog.css';

interface ModalProps {
  /** What the dialog is for, announced when it opens. */
  label: string;
  /** Closes the dialog. Left out, it cannot be closed: no button is drawn, and Escape and the backdrop do nothing. */
  onClose?: () => void;
  /** Room for two columns, such as a form beside a document preview. */
  wide?: boolean;
  /** Dim and blur the page behind more than usual: for the first run, when nothing else should compete. */
  calm?: boolean;
  /** One height whatever it holds, so switching what is inside never resizes the window; long content scrolls inside it. */
  steady?: boolean;
  children: ReactNode;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * A dialog in the middle of the screen: Escape or the backdrop closes it (when it can be closed), and Tab stays inside it. To fade out as it closes,
 * its opener keeps it inside `<AnimatePresence>`; focus and scrolling are handed back as the fade starts, not after it.
 */
export default function Modal({ label, onClose, wide = false, calm = false, steady = false, children }: ModalProps) {
  const panel = useRef<HTMLDivElement>(null);
  const { t } = useTranslation();
  const present = useIsPresent();
  const still = useReducedMotion();
  // Noted while first rendering: what is inside may take the focus before this dialog's own effect runs.
  const [opener] = useState(() => (document.activeElement instanceof HTMLElement ? document.activeElement : null));

  useEffect(() => {
    if (!present) return;
    const scrollBefore = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    // Something inside may have asked for focus already (autoFocus); otherwise start at the first control.
    if (!panel.current?.contains(document.activeElement)) panel.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus();
    return () => {
      document.body.style.overflow = scrollBefore;
      // Without moving the page: the opener may be the page itself, where some browsers leave focus after a click.
      opener?.focus({ preventScroll: true });
    };
  }, [present, opener]);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape' && !event.defaultPrevented) {
      event.stopPropagation();
      onClose?.();
      return;
    }
    if (event.key !== 'Tab' || !panel.current) return;

    const controls = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((control) => !control.closest('[inert]'));
    if (controls.length === 0) return;
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return createPortal(
    <m.div
      className={`dialog-backdrop${calm ? ' dialog-backdrop--calm' : ''}`}
      // On its way out it is already closed: it takes no clicks, keys or focus.
      inert={!present}
      exit={{ opacity: 0, transition: LEAVE }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose?.();
      }}
    >
      <m.div
        ref={panel}
        className={`dialog${wide ? ' dialog--wide' : ''}${steady ? ' dialog--steady' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        onKeyDown={handleKeyDown}
        // Both ends are given here so no transform stays on the open panel: it would trap the fixed country list inside it.
        exit={still ? undefined : { transform: ['translateY(0px) scale(1)', 'translateY(8px) scale(0.98)'], transition: LEAVE }}
      >
        {onClose && (
          <button type="button" className="dialog__close" aria-label={t('common.close')} onClick={onClose}>
            <X size={18} aria-hidden="true" />
          </button>
        )}
        {children}
      </m.div>
    </m.div>,
    document.body
  );
}
