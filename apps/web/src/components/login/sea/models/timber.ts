/**
 * Joinery for the house and all that is made of wood round it: boards and beams with worn edges, their grain laid along
 * their length, shingles, and the many still pieces of one material merged into a single mesh.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mesh } from './materials';

/** x, y or z. */
export type Axis = 0 | 1 | 2;
type Size = readonly [number, number, number];

/** Metres of wood that one tile of its picture covers. */
export const WOOD = 1.1;

/** Flat faces round a solid that holds the origin, each turned outwards whichever way round its corners were named. */
function faceted(faces: THREE.Vector3[][]): THREE.BufferGeometry {
  const out: number[] = [];
  const [edge, other, centre] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (const face of faces) {
    centre.set(0, 0, 0);
    for (const point of face) centre.add(point);
    edge.subVectors(face[1]!, face[0]!).cross(other.subVectors(face[2]!, face[0]!));
    const turned = edge.dot(centre) < 0;
    for (let i = 1; i < face.length - 1; i += 1) {
      for (const point of turned ? [face[0]!, face[i + 1]!, face[i]!] : [face[0]!, face[i]!, face[i + 1]!]) out.push(point.x, point.y, point.z);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** A box with its edges planed off and its corners knocked about: each face and chamfer stays flat, and catches the light. */
export function worn([width, height, depth]: Size, random: () => number = () => 0.5, bevel = 0.008, wear = 0.004): THREE.BufferGeometry {
  const half = [width / 2, height / 2, depth / 2];
  const cut = Math.min(bevel, ...half.map((each) => each * 0.45));
  const rough = Math.min(wear, cut);
  // Each corner is three points, one on each face that meets there.
  const corners = Array.from({ length: 8 }, (_, i) => {
    const sign = [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1];
    const knock = sign.map(() => (random() - 0.5) * 2 * rough);
    return [0, 1, 2].map((face) => new THREE.Vector3().fromArray([0, 1, 2].map((axis) => sign[axis]! * (half[axis]! - (axis === face ? 0 : cut)) + knock[axis]!)));
  });
  const faces: THREE.Vector3[][] = [];
  for (let axis = 0; axis < 3; axis += 1) {
    const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
    const round = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ] as const;
    // The two faces across this axis, and the four chamfers along it.
    for (const side of [0, 1]) faces.push(round.map(([a, b]) => corners[(side << axis) | (a << u) | (b << v)]![axis]!));
    for (const [a, b] of round) {
      const low = (a << u) | (b << v);
      const high = low | (1 << axis);
      faces.push([corners[low]![u]!, corners[high]![u]!, corners[high]![v]!, corners[low]![v]!]);
    }
  }
  for (const corner of corners) faces.push([...corner]);
  return faceted(faces);
}

/** A shingle lying flat, its butt towards +x with the corners clipped. */
export function shingle(long: number, wide: number, thick: number): THREE.BufferGeometry {
  const clip = Math.min(long, wide) * 0.24;
  const outline = [
    [-long / 2, -wide / 2],
    [long / 2 - clip, -wide / 2],
    [long / 2, -wide / 2 + clip],
    [long / 2, wide / 2 - clip],
    [long / 2 - clip, wide / 2],
    [-long / 2, wide / 2],
  ] as const;
  const level = (y: number) => outline.map(([x, z]) => new THREE.Vector3(x, y, z));
  const [low, high] = [level(-thick / 2), level(thick / 2)];
  return faceted([low, high, ...low.map((point, i) => [point, low[(i + 1) % low.length]!, high[(i + 1) % high.length]!, high[i]!])]);
}

/**
 * Lays a texture by size, one tile every `metres`, its u running along `along` wherever a face allows: the grain of a
 * board runs its length. `from` shifts it, so that no two boards show the same piece of wood. Returns a new geometry if
 * the old one shared its corners.
 */
export function grained(geometry: THREE.BufferGeometry, along: Axis, metres = WOOD, from: readonly [number, number] = [0, 0]): THREE.BufferGeometry {
  const out = geometry.index ? geometry.toNonIndexed() : geometry;
  const position = out.attributes.position!;
  const uv = new Float32Array(position.count * 2);
  const [a, b, c, normal, edge] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < position.count; i += 3) {
    a.fromBufferAttribute(position, i);
    b.fromBufferAttribute(position, i + 1);
    c.fromBufferAttribute(position, i + 2);
    normal.subVectors(c, b).cross(edge.subVectors(a, b));
    const size = [Math.abs(normal.x), Math.abs(normal.y), Math.abs(normal.z)];
    const facing = size.indexOf(Math.max(...size));
    const [first, second] = [0, 1, 2].filter((axis) => axis !== facing) as [number, number];
    const [u, v] = second === along ? [second, first] : [first, second];
    for (let corner = i; corner < i + 3; corner += 1) {
      a.fromBufferAttribute(position, corner);
      uv[corner * 2] = a.getComponent(u) / metres + from[0];
      uv[corner * 2 + 1] = a.getComponent(v) / metres + from[1];
    }
  }
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return out;
}

/** A worn board or beam about the origin, its grain along `along`: by default its longest side. */
export function board(random: () => number, size: Size, along?: Axis, bevel?: number, wear?: number): THREE.BufferGeometry {
  const longest = size.indexOf(Math.max(...size)) as Axis;
  return grained(worn(size, random, bevel, wear), along ?? longest, WOOD, [random(), random()]);
}

export interface Joiner {
  /** Puts a piece, already where it belongs, on the pile of its material. `shade` tints it: the material takes vertex colours. */
  add(material: THREE.Material, piece: THREE.BufferGeometry, shade?: number | THREE.Color): void;
  /** Hangs one mesh under `into` for each material. */
  build(into: THREE.Object3D): THREE.Mesh[];
}

export function joiner(): Joiner {
  const piles = new Map<THREE.Material, THREE.BufferGeometry[]>();
  return {
    add(material, piece, shade = 1) {
      const plain = piece.index ? piece.toNonIndexed() : piece;
      const count = plain.attributes.position!.count;
      for (const name of Object.keys(plain.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(name)) plain.deleteAttribute(name);
      if (!plain.attributes.normal) plain.computeVertexNormals();
      if (!plain.attributes.uv) plain.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
      // A piece may come shaded already, vertex by vertex: the shade given tints it further.
      const colour = plain.attributes.color ?? new THREE.BufferAttribute(new Float32Array(count * 3).fill(1), 3);
      const tint = typeof shade === 'number' ? new THREE.Color().setScalar(shade) : shade;
      for (let i = 0; i < count; i += 1) colour.setXYZ(i, colour.getX(i) * tint.r, colour.getY(i) * tint.g, colour.getZ(i) * tint.b);
      plain.setAttribute('color', colour);
      const pile = piles.get(material);
      if (pile) pile.push(plain);
      else piles.set(material, [plain]);
    },
    build(into) {
      const out = [...piles].map(([material, pieces]) => mesh(mergeGeometries(pieces), material));
      piles.clear();
      for (const each of out) into.add(each);
      return out;
    },
  };
}
