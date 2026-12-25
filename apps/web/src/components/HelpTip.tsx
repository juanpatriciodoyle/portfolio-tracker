import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { HelpCircle } from 'lucide-react';
import { useTranslation } from '../i18n/useTranslation';
import { placePopover } from '../lib/popoverPlacement';

interface HelpTipProps {
  /** The word being explained: it names the icon for assistive technology. */
  term: string;
  /** One plain sentence. */
  text: string;
}

/** After the pointer leaves, the explanation waits this long, so the pointer can cross the gap onto it. */
const CLOSE_DELAY_MS = 200;
const POPOVER_WIDTH = 280;
const GAP = 8;
const MARGIN = 12;

/**
 * A "?" that explains one word. It is not a button: the explanation shows while the pointer rests on it or the keyboard is on it, and
 * a mouse click does nothing. A touch screen has no hover, so there a touch shows it until the next touch elsewhere. Esc puts it away.
 * The explanation floats above the page so a table's scrolling area can never cut it off.
 */
export function HelpTip({ term, text }: HelpTipProps) {
  const { t } = useTranslation();
  const [hovering, setHovering] = useState(false);
  const [focused, setFocused] = useState(false);
  const open = hovering || focused;
  const closeTimer = useRef<number | undefined>(undefined);
  const [place, setPlace] = useState<{ top: number; left: number } | null>(null);
  const icon = useRef<HTMLSpanElement | null>(null);
  const popover = useRef<HTMLDivElement | null>(null);
  const id = useId();

  const dismiss = useCallback(() => {
    window.clearTimeout(closeTimer.current);
    setHovering(false);
    setFocused(false);
  }, []);
  const enter = () => {
    window.clearTimeout(closeTimer.current);
    setHovering(true);
  };
  const leave = () => {
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => setHovering(false), CLOSE_DELAY_MS);
  };
  useEffect(() => () => window.clearTimeout(closeTimer.current), []);

  useLayoutEffect(() => {
    if (!open || !icon.current) return;
    setPlace(placePopover(icon.current.getBoundingClientRect(), { width: POPOVER_WIDTH, viewportWidth: window.innerWidth, gap: GAP, margin: MARGIN }));
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dismiss();
    };
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!icon.current?.contains(target) && !popover.current?.contains(target)) dismiss();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    window.addEventListener('scroll', dismiss, true);
    window.addEventListener('resize', dismiss);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('scroll', dismiss, true);
      window.removeEventListener('resize', dismiss);
    };
  }, [open, dismiss]);

  return (
    <span className="help-tip">
      <span
        ref={icon}
        role="img"
        tabIndex={0}
        className="help-tip__icon"
        aria-label={t('holdings.help.about', { term })}
        aria-describedby={open ? id : undefined}
        data-open={open}
        onMouseEnter={enter}
        onMouseLeave={leave}
        // A press would focus the icon and leave the explanation open after the pointer has gone.
        onMouseDown={(event) => event.preventDefault()}
        onPointerUp={(event) => {
          if (event.pointerType === 'touch') enter();
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      >
        <HelpCircle size={14} aria-hidden="true" />
      </span>
      {open &&
        createPortal(
          <div
            ref={popover}
            id={id}
            role="tooltip"
            className="help-tip__popover"
            onMouseEnter={enter}
            onMouseLeave={leave}
            style={{ top: place?.top ?? 0, left: place?.left ?? 0, width: POPOVER_WIDTH, visibility: place ? 'visible' : 'hidden' }}
          >
            {text}
          </div>,
          document.body
        )}
    </span>
  );
}

export default HelpTip;
