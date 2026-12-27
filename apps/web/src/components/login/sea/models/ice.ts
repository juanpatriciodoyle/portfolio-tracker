/** The frozen sea's gear: his skis and the ropes he tows by, and the plain wool hats they all put on. */
import * as THREE from 'three';
import type { Pose } from '../../../../lib/sea/pose';
import { armPoint } from '../../../../lib/sea/rig';
import { box, cylinder, mesh, standard } from './materials';
import type { PersonModel } from './person';
import { surface } from './surfaces';

export interface IceModel {
  root: THREE.Group;
  set(pose: Pose): void;
}

/** A hat's shape from the edge of its turned-up brim to its crown, as (out, up) in head radii. */
const HAT = [
  [0.95, 0],
  [1.01, 0.04],
  [1.02, 0.25],
  [0.96, 0.3],
  [0.96, 0.31],
  [0.93, 0.54],
  [0.83, 0.76],
  [0.63, 0.94],
  [0.35, 1.05],
  [0.001, 1.09],
] as const;
/** The points of `HAT` that are the brim, and the stitches round it. */
const BRIM = 4;
const AROUND = 56;

/** Knitted: a turned-up brim in ribs, a shade darker in the furrows, and a soft round crown. */
function knitted(head: number): THREE.BufferGeometry {
  const geometry = new THREE.LatheGeometry(
    HAT.map(([out, up]) => new THREE.Vector2(out * head, up * head)),
    AROUND,
  );
  const position = geometry.attributes.position!;
  const colours = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i += 1) {
    const rib = i % HAT.length < BRIM ? Math.floor(i / HAT.length) % 2 : -1;
    const proud = rib < 0 ? 1 : 1 + (rib ? -0.018 : 0.022);
    position.setXYZ(i, position.getX(i) * proud, position.getY(i), position.getZ(i) * proud);
    colours.fill(rib < 0 ? 1 : rib ? 0.62 : 0.92, i * 3, i * 3 + 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** A plain wool hat, stretched to fit: front to back, up, and side to side, for the hair each has under it. */
function hat(person: PersonModel, colour: string, [long, tall, wide]: readonly [number, number, number]): THREE.Group {
  const h = person.headSize;
  const wool = surface('cloth', colour, { repeat: [7, 2], bump: 1.5, shine: 0.18, roughness: 1, side: THREE.DoubleSide, vertexColors: true });
  const group = new THREE.Group();
  const crown = mesh(knitted(h), wool);
  crown.scale.set(long, tall, wide);
  group.add(crown);
  // Pushed back a little: clear of the brows in front, low over the nape.
  group.position.set(-h * 0.04, h * 1.44, 0);
  group.rotation.z = 0.14;
  person.head.add(group);
  return group;
}

export function makeIce(father: PersonModel, twinA: PersonModel, twinB: PersonModel, mother: PersonModel): IceModel {
  const root = new THREE.Group();
  // His for the quiff, theirs for two buns, hers for long hair.
  const hats = [hat(father, '#2f5f9e', [1.08, 1.06, 1.03]), hat(twinA, '#3f7a3a', [1, 1.19, 1.32]), hat(twinB, '#c2303a', [1, 1.19, 1.32])];
  const hers = hat(mother, '#6d3f97', [1, 1, 1.24]);

  const board = standard('#8a5a34', { roughness: 0.4, emissive: '#3a2414', emissiveIntensity: 0.5 });
  const skis = [father.shins.left, father.shins.right].map((shin) => {
    const ski = new THREE.Group();
    const flat = box(1.45, 0.035, 0.11, board, 0.14, 0, 0);
    const tip = box(0.26, 0.035, 0.11, board, 0.95, 0.06, 0);
    tip.rotation.z = 0.5;
    ski.add(flat, tip);
    ski.position.y = -father.shin - 0.085;
    shin.add(ski);
    return ski;
  });

  const rope = standard('#cbb184', { roughness: 1, emissive: '#6b5836', emissiveIntensity: 0.6 });
  const ropes = [0, 1].map(() => {
    const line = cylinder(0.014, 0.014, 1, rope, 0, 0, 0, 5);
    root.add(line);
    return line;
  });
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  const along = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);

  const fit = (group: THREE.Object3D, amount: number) => {
    group.visible = amount > 0.02;
    group.scale.setScalar(Math.max(0.001, amount));
  };

  return {
    root,
    set(pose) {
      const { skis: towing, hats: worn } = pose.gear;
      for (const each of hats) fit(each, worn);
      fit(hers, pose.props.shawl);
      for (const ski of skis) fit(ski, towing);
      const facing = Math.cos(pose.boat.yaw) >= 0 ? 1 : -1;
      const dad = pose.father;
      ropes.forEach((line, index) => {
        const side = index ? 1 : -1;
        line.visible = towing > 0.5;
        if (!line.visible) return;
        const hand = armPoint('father', { x: dad.x, y: dad.y, z: dad.z, yaw: dad.yaw, roll: dad.roll, joints: (joint) => dad[joint] }, side);
        // From the bow to each of his hands.
        from.set(pose.boat.x + facing * 2.35, pose.boat.y + 0.62, side * 0.06);
        to.set(hand.x, hand.y, hand.z);
        along.copy(to).sub(from);
        const length = along.length();
        line.position.copy(from).addScaledVector(along, 0.5);
        line.quaternion.setFromUnitVectors(up, along.normalize());
        line.scale.set(1, length, 1);
      });
    },
  };
}
