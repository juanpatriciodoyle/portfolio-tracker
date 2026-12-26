/** The order of Home's sections: the usual one, the person's own over it, and the moves they make. Pure. */
import type { HomeSection } from '../contracts';

/** The order before the person moves anything: the month goes above the chart only when it comes first for them. */
export function defaultOrder(monthFirst: boolean): HomeSection[] {
  return monthFirst ? ['MONTH', 'CHART', 'HOLDINGS', 'CASH', 'HISTORY'] : ['CHART', 'MONTH', 'HOLDINGS', 'CASH', 'HISTORY'];
}

/** The person's order over the usual one: theirs as they left it, and anything they never placed where it usually goes. */
export function orderSections(saved: readonly HomeSection[] | null, usual: readonly HomeSection[]): HomeSection[] {
  if (!saved) return [...usual];
  const order = [...saved];
  usual.forEach((section, index) => {
    if (order.includes(section)) return;
    // After the nearest section that usually comes before it and is placed; at the top when there is none.
    const before = usual.slice(0, index).reverse().find((candidate) => order.includes(candidate));
    order.splice(before ? order.indexOf(before) + 1 : 0, 0, section);
  });
  return order;
}

/** A new order of the sections on screen, written into the places they held: one that is not on screen keeps its own. */
export function placeShown(order: readonly HomeSection[], shown: readonly HomeSection[]): HomeSection[] {
  const onScreen = new Set(shown);
  let next = 0;
  return order.map((section) => (onScreen.has(section) ? shown[next++] : section));
}

export type Move = 'up' | 'down' | 'first' | 'last';

/** One section moved one place or to an end among those on screen; the same order when it cannot go further. */
export function moveSection(shown: readonly HomeSection[], section: HomeSection, move: Move): HomeSection[] {
  const from = shown.indexOf(section);
  const to = { up: from - 1, down: from + 1, first: 0, last: shown.length - 1 }[move];
  const next = [...shown];
  if (from < 0 || to < 0 || to >= shown.length) return next;
  next.splice(from, 1);
  next.splice(to, 0, section);
  return next;
}
