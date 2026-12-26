import { GripHorizontal } from 'lucide-react';
import { useDragControls } from 'motion/react';
import { Reorder } from 'motion/react-m';
import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { HomeSection } from '../contracts';
import { useGlide } from '../hooks/useGlide';
import { useTranslation } from '../i18n/useTranslation';
import { MOVE } from '../lib/motionTokens';
import { moveSection, type Move } from '../lib/sectionOrder';

export interface HomeSectionView {
  /** The section's title, for the name of its handle. */
  name: string;
  content: ReactNode;
}

interface HomeSectionsProps {
  /** The sections on screen, in the order they are shown. */
  order: HomeSection[];
  section: (key: HomeSection) => HomeSectionView;
  /** Sections can be moved once their order can be saved. */
  movable: boolean;
  /** Dragged into this order, and not yet let go. */
  onReorder: (order: HomeSection[]) => void;
  onDrop: () => void;
  /** Moved in one step, from the keyboard. */
  onMove: (order: HomeSection[]) => void;
}

const KEYS: Partial<Record<string, Move>> = { ArrowUp: 'up', ArrowDown: 'down', Home: 'first', End: 'last' };
const AT_ONCE = { duration: 0 };
/** Let go, a section settles into its place quickly and without overshooting (critically damped). */
const SETTLE = { bounceStiffness: 600, bounceDamping: 49 };

/**
 * Home under the two main figures: whole sections, each with a handle at its top edge. Dragging the handle moves the
 * section and the others make room; the arrow keys do the same. Only what the person asks for glides: a move, or opening
 * or closing something above a section (see `useGlide`). Anything else that shifts one happens at once.
 */
export default function HomeSections({ order, section, movable, onReorder, onDrop, onMove }: HomeSectionsProps) {
  const { t } = useTranslation();
  const hint = useId();
  const [dragging, setDragging] = useState<HomeSection | null>(null);
  const { glide, gliding } = useGlide();
  const [announcement, setAnnouncement] = useState('');
  const list = useRef<HTMLDivElement>(null);
  /** The handle a section was just moved with by key: it is brought into view once the section is in its new place. */
  const followed = useRef<HTMLButtonElement | null>(null);

  // A section moved in the page restarts its entrances: they are jumped to their end, so nothing plays twice.
  const arranged = order.join();
  const drawn = useRef(arranged);
  useLayoutEffect(() => {
    if (drawn.current === arranged) return;
    drawn.current = arranged;
    list.current?.getAnimations?.({ subtree: true }).forEach((animation) => {
      if ('animationName' in animation && animation.effect?.getComputedTiming().iterations !== Infinity) animation.finish();
    });
    followed.current?.scrollIntoView?.({ block: 'nearest' });
    followed.current = null;
  }, [arranged]);

  const announce = (key: HomeSection, now: readonly HomeSection[]) =>
    setAnnouncement(t('sections.moved', { name: section(key).name, place: now.indexOf(key) + 1, total: now.length }));

  const move = (key: HomeSection, event: KeyboardEvent<HTMLButtonElement>) => {
    const step = KEYS[event.key];
    if (!step) return;
    event.preventDefault();
    const next = moveSection(order, key, step);
    if (next.join() === arranged) return;
    followed.current = event.currentTarget;
    glide();
    onMove(next);
    announce(key, next);
  };

  return (
    <>
      <Reorder.Group as="div" ref={list} axis="y" values={order} onReorder={onReorder} className="home-sections" data-dragging={dragging ? true : undefined}>
        {order.map((key) => (
          <Section
            key={key}
            id={key}
            view={section(key)}
            movable={movable}
            dragging={dragging === key}
            hint={hint}
            transition={{ layout: gliding || dragging !== null ? MOVE : AT_ONCE }}
            onDragStart={() => setDragging(key)}
            onDragEnd={() => {
              setDragging(null);
              announce(key, order);
              onDrop();
            }}
            onKeyDown={(event) => move(key, event)}
          />
        ))}
      </Reorder.Group>
      <p id={hint} className="visually-hidden">
        {t('sections.hint')}
      </p>
      <p className="visually-hidden" role="status">
        {announcement}
      </p>
    </>
  );
}

interface SectionProps {
  id: HomeSection;
  view: HomeSectionView;
  movable: boolean;
  dragging: boolean;
  /** The element that says how a handle is used. */
  hint: string;
  transition: { layout: typeof MOVE | typeof AT_ONCE };
  onDragStart: () => void;
  onDragEnd: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
}

/** One section and its handle. Only the handle starts a drag: everything in the section keeps working as it did. */
function Section({ id, view, movable, dragging, hint, transition, onDragStart, onDragEnd, onKeyDown }: SectionProps) {
  const { t } = useTranslation();
  const controls = useDragControls();

  return (
    <Reorder.Item
      as="div"
      value={id}
      className={`home-block${dragging ? ' is-dragging' : ''}`}
      data-section={id}
      // The handle is the stop for the keyboard, not the whole section.
      tabIndex={-1}
      dragListener={false}
      dragControls={controls}
      dragTransition={SETTLE}
      layout="position"
      transition={transition}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
    >
      {movable && (
        <button
          type="button"
          className="home-block__handle"
          aria-label={t('sections.move', { name: view.name })}
          aria-describedby={hint}
          onPointerDown={(event) => {
            if (event.button !== 0) return;
            // Without this the drag would also select the text it passes over.
            event.preventDefault();
            controls.start(event);
          }}
          onKeyDown={onKeyDown}
        >
          <GripHorizontal size={18} aria-hidden="true" />
        </button>
      )}
      {view.content}
    </Reorder.Item>
  );
}
