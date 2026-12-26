import { useEffect, useState } from 'react';
import type { HomeSection } from '../contracts';
import type { MutationResult } from '../lib/apiErrors';
import { readOrder, storeOrder } from '../lib/rememberedArrangement';
import { orderSections, placeShown } from '../lib/sectionOrder';

/** How long the note about a move that was not saved stays on screen. */
const FAILED_MS = 7000;

interface SectionOrderInput {
  userId: string;
  onScreen: boolean;
  /** The order saved with the profile; null: never moved; undefined while it has not been read. */
  saved: HomeSection[] | null | undefined;
  /** The order for someone who has not moved anything. */
  usual: readonly HomeSection[];
  save: (order: HomeSection[]) => Promise<MutationResult>;
}

/**
 * The order Home's sections are in. The person's moves show at once and are saved with their profile; one that cannot
 * be saved is taken back, so what is on screen is what is kept. Until the profile is read it opens as it last did here.
 */
export function useSectionOrder({ userId, onScreen, saved, usual, save }: SectionOrderInput) {
  const [remembered] = useState(() => readOrder(userId));
  /** Moved on screen and not yet part of what was read. */
  const [moved, setMoved] = useState<HomeSection[] | null>(null);
  const [failed, setFailed] = useState(false);

  if (!onScreen && (moved !== null || failed)) {
    setMoved(null);
    setFailed(false);
  }

  const kept = saved === undefined ? remembered : saved;
  const order = moved ?? orderSections(kept, usual);

  useEffect(() => {
    if (saved !== undefined) storeOrder(userId, saved);
  }, [saved, userId]);

  useEffect(() => {
    if (!failed) return;
    const timer = setTimeout(() => setFailed(false), FAILED_MS);
    return () => clearTimeout(timer);
  }, [failed]);

  const persist = async (next: HomeSection[]) => {
    setFailed(false);
    const result = await save(next);
    // The answer is now in `saved`, or the move is undone.
    setMoved((current) => (current === null || current.join() === next.join() ? null : current));
    if (!result.ok) setFailed(true);
  };

  return {
    order,
    /** The last move could not be saved and was taken back. */
    failed,
    /** The sections on screen were put in this order, mid-drag. */
    reorder: (shown: readonly HomeSection[]) => setMoved(placeShown(order, shown)),
    /** The drag ended: keep what it made, if it changed anything. */
    drop: () => {
      if (moved !== null && moved.join() !== orderSections(kept, usual).join()) void persist(moved);
      else setMoved(null);
    },
    /** A move made in one step, from the keyboard: shown and saved at once. */
    apply: (shown: readonly HomeSection[]) => {
      const next = placeShown(order, shown);
      if (next.join() === order.join()) return;
      setMoved(next);
      void persist(next);
    },
  };
}
