/** The geometry of the allocation donut, in the units of its square viewBox. */
export const DONUT_SIZE = 280;
export const DONUT_CENTRE = DONUT_SIZE / 2;
export const DONUT_INNER_RADIUS = 86;
export const DONUT_OUTER_RADIUS = 118;
/** How much a slice grows from the centre when it is pointed at. */
export const DONUT_LIFT = 1.05;
/** The pointer is read out to here, so the outer edge of a lifted slice still counts as that slice. */
export const DONUT_HIT_RADIUS = DONUT_OUTER_RADIUS * DONUT_LIFT;

const FULL_TURN = Math.PI * 2;

export interface SliceAngles {
  start: number;
  end: number;
}

/** Where each amount starts and ends, clockwise from 12 o'clock. Nothing to share out gives no slices. */
export function sliceAngles(amounts: number[]): SliceAngles[] {
  const total = amounts.reduce((sum, amount) => sum + amount, 0);
  if (total <= 0) return [];

  let angle = -Math.PI / 2;
  return amounts.map((amount) => {
    const start = angle;
    angle += (amount / total) * FULL_TURN;
    return { start, end: angle };
  });
}

/** The path of one slice of the ring. A slice that is the whole turn is drawn as two circles, as one arc cannot close on itself. */
export function slicePath({ start, end }: SliceAngles, outer: number = DONUT_OUTER_RADIUS, inner: number = DONUT_INNER_RADIUS): string {
  const c = DONUT_CENTRE;
  const sweep = end - start;

  if (sweep >= FULL_TURN - 0.001) {
    return `M ${c} ${c - outer} A ${outer} ${outer} 0 1 1 ${c - 0.01} ${c - outer} M ${c} ${c - inner} A ${inner} ${inner} 0 1 0 ${c - 0.01} ${c - inner} Z`;
  }

  const point = (radius: number, angle: number) => `${c + radius * Math.cos(angle)} ${c + radius * Math.sin(angle)}`;
  const large = sweep > Math.PI ? 1 : 0;
  return `M ${point(outer, start)} A ${outer} ${outer} 0 ${large} 1 ${point(outer, end)} L ${point(inner, end)} A ${inner} ${inner} 0 ${large} 0 ${point(inner, start)} Z`;
}
