/**
 * What the sculpting script and the game must agree on for the people in clay: which parts move with which joint, what
 * each vertex is made of, how big the head is for its body and where the face sits on it. Nothing here draws.
 */
import type { Kind } from '../../../../lib/sea/rig';

/** Who has been sculpted: the family (one mould for both twins) and the fisherman a trip may bring. */
export const SCULPTED = ['father', 'mother', 'twin', 'fisher'] as const;
export type Sculpted = (typeof SCULPTED)[number];
/** Whose build and poses each follows. */
export const KIND_OF: Record<Sculpted, Kind> = { father: 'father', mother: 'mother', twin: 'twin', fisher: 'father' };

/** The joints a clay body bends at, in the order its vertices name them. */
export const BONES = ['hips', 'spine', 'neck', 'legL', 'kneeL', 'legR', 'kneeR', 'armL', 'elbowL', 'armR', 'elbowR'] as const;
export type Bone = (typeof BONES)[number];

/** What a vertex is made of: the game gives each its colour. */
export const CLAY = ['skin', 'shirt', 'shorts', 'shoe', 'hair', 'roots', 'beard', 'ribbon', 'trim'] as const;
export type Clay = (typeof CLAY)[number];

/** A clay head is bigger than a real one, so that a face on it reads from far away. */
export const HEAD_SCALE: Record<Sculpted, number> = { father: 1.38, mother: 1.35, twin: 1.15, fisher: 1.38 };

/** How far the limbs stand out from the body while it is sculpted, so that they do not stick to it. Radians. */
export const BIND = { arm: 0.5, leg: 0.07 } as const;

/** The face, in head radii from the middle of the head: forward (x), up (y) and across (z). */
export const FACE_AT = {
  centre: { x: 0.07, y: 0.98 },
  eye: { y: 0.1, z: 0.35, radius: 0.195 },
  brow: { y: 0.43, inner: 0.13, outer: 0.6 },
  mouth: { y: -0.47, half: 0.34, lip: 0.05 },
} as const;

/** The height field of the front of the head, over y and z, that the brows and mouth are laid on. */
export const FRONT = { rows: 25, cols: 25, from: -0.8, to: 0.8 } as const;

export interface ClayPart {
  name: 'body' | 'head' | 'hair' | 'tail' | 'skirt';
  vertices: number;
  indices: number;
  /** Byte offsets into the data that follows the header. Only the body is skinned. */
  at: { position: number; normal: number; material: number; index: number; joints?: number; weights?: number };
}

export interface ClayHeader {
  people: Partial<Record<Sculpted, { parts: ClayPart[]; front: number[]; build: Record<string, number>; bind: { arm: number; leg: number } }>>;
}

/** Positions are kept as whole tenths of a millimetre. */
export const UNIT = 1e-4;
