/**
 * A face in clay: two eyes with their lids and pupils, two brows and a mouth, set on a sculpted head. What it shows is
 * handed to it; nothing here moves by itself.
 */
import * as THREE from 'three';
import { clamp } from '../../../../lib/sea/math';
import type { FigurePose } from '../../../../lib/sea/pose';
import { clay } from './clay';
import { FACE_AT, FRONT } from './clayShape';

/** What sets one face apart from another. `arch` and `thick` shape the brows, `tall` the eyes (1 round), `proud` how far the lips stand out, in lip radii. */
export interface Features {
  skin: THREE.Color;
  brow: THREE.Color;
  lips: THREE.ColorRepresentation;
  iris: THREE.ColorRepresentation;
  arch: number;
  thick: number;
  tall: number;
  proud: number;
}

export interface Face {
  root: THREE.Group;
  set(pose: FigurePose): void;
}

/** A tapered string of clay along a path, laid again whenever the path changes. */
function worm(points: number, sides: number, material: THREE.Material) {
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(new Float32Array(points * sides * 3), 3);
  const normal = new THREE.BufferAttribute(new Float32Array(points * sides * 3), 3);
  geometry.setAttribute('position', position);
  geometry.setAttribute('normal', normal);
  const index: number[] = [];
  for (let i = 0; i < points - 1; i += 1) {
    for (let side = 0; side < sides; side += 1) {
      const [a, b] = [i * sides + side, i * sides + ((side + 1) % sides)];
      index.push(a, b, a + sides, b, b + sides, a + sides);
    }
  }
  geometry.setIndex(index);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  const path = Array.from({ length: points }, () => new THREE.Vector3());
  const [along, up, out, way] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  return {
    mesh,
    path,
    /** Lays it along `path`, `radius` thick in the middle and a little thinner at the ends. */
    lay(radius: number) {
      for (let i = 0; i < points; i += 1) {
        along.subVectors(path[Math.min(points - 1, i + 1)]!, path[Math.max(0, i - 1)]!).normalize();
        up.set(1, 0, 0).cross(along).normalize();
        out.crossVectors(along, up);
        const thick = radius * (0.45 + 0.55 * Math.sin(Math.PI * (0.08 + 0.84 * (i / (points - 1)))));
        for (let side = 0; side < sides; side += 1) {
          const angle = (side / sides) * Math.PI * 2;
          way.copy(up).multiplyScalar(Math.cos(angle)).addScaledVector(out, Math.sin(angle));
          normal.setXYZ(i * sides + side, way.x, way.y, way.z);
          position.setXYZ(i * sides + side, path[i]!.x + way.x * thick, path[i]!.y + way.y * thick, path[i]!.z + way.z * thick);
        }
      }
      position.needsUpdate = true;
      normal.needsUpdate = true;
    },
  };
}

/** A flat band between two paths: the dark of the mouth, and the teeth. */
function band(points: number, material: THREE.Material) {
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(new Float32Array(points * 6), 3);
  geometry.setAttribute('position', position);
  geometry.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from({ length: points * 6 }, (_, i) => (i % 3 === 0 ? 1 : 0)), 3));
  const index: number[] = [];
  for (let i = 0; i < points - 1; i += 1) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
  geometry.setIndex(index);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  return {
    mesh,
    set(i: number, top: THREE.Vector3, bottom: THREE.Vector3, back: number) {
      position.setXYZ(i * 2, top.x - back, top.y, top.z);
      position.setXYZ(i * 2 + 1, bottom.x - back, bottom.y, bottom.z);
      position.needsUpdate = true;
    },
  };
}

/** `radius` is the head's; `front` the height field of its face. */
export function makeFace(radius: number, front: readonly number[], features: Features): Face {
  const H = radius;
  const root = new THREE.Group();
  const middle = FACE_AT.centre.y * H;

  /** How far forward the face is at a height and across, both in head radii from its middle. */
  const forward = (y: number, z: number): number => {
    const span = FRONT.to - FRONT.from;
    const row = clamp((y - FRONT.from) / span, 0, 1) * (FRONT.rows - 1);
    const col = clamp((z - FRONT.from) / span, 0, 1) * (FRONT.cols - 1);
    const [r, c] = [Math.min(FRONT.rows - 2, Math.floor(row)), Math.min(FRONT.cols - 2, Math.floor(col))];
    const at = (dr: number, dc: number) => front[(r + dr) * FRONT.cols + c + dc]!;
    const near = at(0, 0) + (at(0, 1) - at(0, 0)) * (col - c);
    const far = at(1, 0) + (at(1, 1) - at(1, 0)) * (col - c);
    return near + (far - near) * (row - r);
  };

  const white = clay('#efe9dd', 0.24);
  const dark = clay('#241712', 0.08);
  const spark = new THREE.MeshBasicMaterial({ color: '#fff6e4' });
  const coloured = clay(features.iris, 0.16);
  const lid = clay(features.skin);
  lid.side = THREE.DoubleSide;
  const r = FACE_AT.eye.radius * H;
  const eyes = [-1, 1].map((side) => {
    const centre = new THREE.Vector3(forward(FACE_AT.eye.y, side * FACE_AT.eye.z) - r * 0.64, middle + FACE_AT.eye.y * H, side * FACE_AT.eye.z * H);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), white);
    ball.position.copy(centre);
    ball.scale.y = features.tall;
    const iris = new THREE.Mesh(new THREE.SphereGeometry(r * 0.56, 16, 12), coloured);
    iris.scale.x = 0.5;
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(r * 0.32, 12, 8), dark);
    pupil.scale.x = 0.55;
    const glint = new THREE.Mesh(new THREE.SphereGeometry(r * 0.13, 8, 6), spark);
    // The upper lid: half a shell over the eye, tipped forward to shut it.
    const cover = new THREE.Mesh(new THREE.SphereGeometry(r * 1.1, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), lid);
    cover.position.copy(centre);
    cover.scale.y = features.tall;
    root.add(ball, iris, pupil, glint, cover);
    return { side, centre, iris, pupil, glint, cover };
  });

  const browClay = clay(features.brow);
  const brows = [-1, 1].map((side) => {
    const string = worm(9, 8, browClay);
    root.add(string.mesh);
    return { side, string };
  });

  const POINTS = 15;
  const lips = clay(features.lips, 0.14);
  const [upper, lower] = [worm(POINTS, 7, lips), worm(POINTS, 7, lips)];
  const inside = band(POINTS, new THREE.MeshStandardMaterial({ color: '#2c0d0a', roughness: 1, side: THREE.DoubleSide }));
  const teeth = band(POINTS, new THREE.MeshStandardMaterial({ color: '#efe6d4', roughness: 0.6, emissive: '#efe6d4', emissiveIntensity: 0.16, side: THREE.DoubleSide }));
  root.add(upper.mesh, lower.mesh, inside.mesh, teeth.mesh);
  const tooth = new THREE.Vector3();
  const look = new THREE.Vector3();

  const place = (out: THREE.Vector3, y: number, z: number, lift: number) => out.set(forward(y, z) + lift, middle + y * H, z * H);

  return {
    root,
    set(pose) {
      const lids = clamp(pose.lids, 0, 1);
      for (const { centre, iris, pupil, glint, cover } of eyes) {
        look.set(1, clamp(pose.gazeY, -1, 1) * 0.42, clamp(pose.gazeX, -1, 1) * 0.55).normalize();
        iris.position.copy(centre).addScaledVector(look, r * 0.8);
        pupil.position.copy(centre).addScaledVector(look, r * 1.02);
        glint.position.copy(pupil.position).add(look.set(r * 0.18, r * 0.2, r * 0.14));
        cover.rotation.z = 0.72 - lids * 1.95;
        // Shut, the eye is under the lid.
        iris.visible = pupil.visible = glint.visible = lids < 0.82;
      }

      const { brow } = FACE_AT;
      for (const { side, string } of brows) {
        string.path.forEach((point, i) => {
          const t = i / (string.path.length - 1);
          const y = brow.y + pose.brow * 0.11 + pose.knit * (0.15 * (1 - t) - 0.05 * t) + features.arch * Math.sin(Math.PI * t) - 0.035 * t;
          place(point, y, side * (brow.inner + (brow.outer - brow.inner) * t), features.thick * H * 0.45);
        });
        string.lay(features.thick * H);
      }

      const { mouth } = FACE_AT;
      const open = clamp(pose.open, 0, 1.1);
      const smile = clamp(pose.smile, -1.1, 1.1);
      const half = mouth.half * (1 - 0.3 * open * (1 - Math.max(0, smile)) + 0.14 * Math.max(0, smile));
      for (let i = 0; i < POINTS; i += 1) {
        const t = (i / (POINTS - 1)) * 2 - 1;
        const bend = mouth.y + smile * 0.13 * (t * t - 0.42);
        const round = 1 - t * t;
        place(upper.path[i]!, bend + open * 0.07 * round, t * half, mouth.lip * H * features.proud);
        place(lower.path[i]!, bend - open * 0.2 * round, t * half, mouth.lip * H * features.proud);
        // Its dark and its teeth stand just clear of the face, which bulges between the two lips.
        inside.set(i, upper.path[i]!, lower.path[i]!, mouth.lip * H * (features.proud - 0.25));
        tooth.copy(upper.path[i]!);
        tooth.y -= Math.min(0.09, open * 0.32) * round * H;
        teeth.set(i, upper.path[i]!, tooth, mouth.lip * H * (features.proud - 0.45));
      }
      upper.lay(mouth.lip * H);
      lower.lay(mouth.lip * H);
    },
  };
}
