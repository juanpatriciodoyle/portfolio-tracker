import { useEffect, useState, type ComponentType, type RefObject } from 'react';
import type { AnimatedFigureProps } from '../components/AnimatedFigure';

let loading: Promise<ComponentType<AnimatedFigureProps> | null> | undefined;

/** Fetched once, after something is on screen. Null when it cannot be had: the figure then stays as it is. */
const loadAnimatedFigure = () =>
  (loading ??= import('../components/AnimatedFigure').then(
    (module) => module.default,
    () => null
  ));

/**
 * The animated figure, once it can take over from the one in `node` without being seen: its code has arrived and no
 * digit is moving. Null until then, and always when `wanted` is false or the browser cannot say what is moving.
 */
export function useAnimatedFigure(node: RefObject<HTMLElement | null>, text: string, wanted: boolean): ComponentType<AnimatedFigureProps> | null {
  const [ready, setReady] = useState<ComponentType<AnimatedFigureProps> | null>(null);

  useEffect(() => {
    const element = node.current;
    if (!wanted || ready !== null || !element || typeof element.getAnimations !== 'function') return;
    let cancelled = false;
    void (async () => {
      const Figure = await loadAnimatedFigure();
      if (!Figure || cancelled) return;
      // Waits for the roll in progress. A change meanwhile runs this again, since `text` changes with it.
      await Promise.allSettled(element.getAnimations({ subtree: true }).map((animation) => animation.finished));
      if (!cancelled) setReady(() => Figure);
    })();
    return () => {
      cancelled = true;
    };
  }, [node, text, wanted, ready]);

  return wanted ? ready : null;
}
