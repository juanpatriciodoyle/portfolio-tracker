/** The frozen sea's gear: his skis and the ropes he tows by, and the striped wool hats with ear flaps they all put on. */
import * as THREE from 'three';
import type { Pose } from '../../../../lib/sea/pose';
import { armPoint } from '../../../../lib/sea/rig';
import { box, cylinder, mesh, paint, standard } from './materials';
import type { PersonModel } from './person';

export interface IceModel {
  root: THREE.Group;
  set(pose: Pose): void;
}

/** Bands of dyed wool, with a row of little figures. */
function wool(base: string, band: string): THREE.CanvasTexture {
  return paint(128, 64, (context) => {
    context.fillStyle = base;
    context.fillRect(0, 0, 128, 64);
    for (const [y, tall, color] of [
      [8, 6, band],
      [20, 3, '#f2ead8'],
      [34, 10, band],
      [50, 4, '#f2ead8'],
    ] as const) {
      context.fillStyle = color;
      context.fillRect(0, y, 128, tall);
    }
    context.fillStyle = '#1d1a22';
    for (let x = 4; x < 128; x += 12) context.fillRect(x, 37, 5, 4);
  });
}

/** A knitted cap with flaps over the ears and a tassel, fitted to a head. */
function hat(person: PersonModel, base: string, band: string): THREE.Group {
  const h = person.headSize;
  const knit = standard('#ffffff', { map: wool(base, band), roughness: 1, emissive: base, emissiveIntensity: 0.18, side: THREE.DoubleSide });
  const group = new THREE.Group();
  const crown = mesh(new THREE.SphereGeometry(h * 1.2, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.46), knit, 0, 0, 0);
  crown.scale.set(1.02, 1.12, 1);
  group.add(crown);
  for (const side of [-1, 1]) {
    const flap = mesh(new THREE.ConeGeometry(h * 0.46, h * 0.9, 10, 1, true), knit, -h * 0.06, -h * 0.28, side * h * 1.04);
    flap.rotation.x = Math.PI;
    flap.scale.z = 0.3;
    group.add(flap, cylinder(h * 0.035, h * 0.035, h * 0.6, knit, -h * 0.06, -h * 0.95, side * h * 1.04, 5));
  }
  group.add(mesh(new THREE.SphereGeometry(h * 0.3, 10, 8), standard(band, { roughness: 1, emissive: band, emissiveIntensity: 0.2 }), 0, h * 1.42, 0));
  group.position.set(0.004, h * 1.32, 0);
  person.head.add(group);
  return group;
}

export function makeIce(father: PersonModel, twinA: PersonModel, twinB: PersonModel, mother: PersonModel): IceModel {
  const root = new THREE.Group();
  const hats = [hat(father, '#2f5f9e', '#c2303a'), hat(twinA, '#3f7a3a', '#e0a52c'), hat(twinB, '#c2303a', '#2f9d8f')];
  const hers = hat(mother, '#6d3f97', '#e8792b');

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
