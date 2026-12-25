export interface Point {
  x: number;
  y: number;
}

const unit = (value: number) => Math.max(-1, Math.min(1, value));

/** Where the pointer is, from -1 (left or top edge) to 1 (right or bottom edge), 0 in the middle. */
export function pointerFromCentre(pointer: Point, viewport: { width: number; height: number }): Point {
  if (!(viewport.width > 0) || !(viewport.height > 0)) return { x: 0, y: 0 };
  return { x: unit((pointer.x / viewport.width) * 2 - 1), y: unit((pointer.y / viewport.height) * 2 - 1) };
}

/** How far a layer moves, in pixels: against the pointer, and further the nearer the layer is. */
export const layerShift = (fromCentre: number, depth: number): number => (fromCentre === 0 ? 0 : -fromCentre * depth);
