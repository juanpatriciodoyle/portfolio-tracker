/**
 * Diving gear: the tank on his back, the mask, the fins and the torch in his hand, and the rope the girls hold him by.
 * Until the chain catches the boat, it lies stowed in the stern.
 */
import * as THREE from 'three';
import type { Pose } from '../../../../lib/sea/pose';
import { box, cylinder, mesh, standard } from './materials';
import type { PersonModel } from './person';

export interface DiverModel {
  root: THREE.Group;
  set(pose: Pose): void;
}

export function makeDiver(father: PersonModel, boat: THREE.Object3D): DiverModel {
  const root = new THREE.Group();
  const steel = standard('#c9a227', { metalness: 0.55, roughness: 0.35, emissive: '#5a4606', emissiveIntensity: 0.5 });
  const black = standard('#181b20', { roughness: 0.55, emissive: '#0c0f14', emissiveIntensity: 0.4 });
  const rubber = standard('#1f9e8f', { roughness: 0.6, emissive: '#0d4a43', emissiveIntensity: 0.5 });
  const glass = new THREE.MeshStandardMaterial({ color: '#aee4ff', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.55, emissive: '#2a6a88', emissiveIntensity: 0.5 });

  const tank = new THREE.Group();
  tank.add(cylinder(0.085, 0.085, 0.46, steel, 0, 0, 0, 14), mesh(new THREE.SphereGeometry(0.085, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), steel, 0, 0.23, 0), cylinder(0.025, 0.025, 0.07, black, 0, 0.33, 0, 8));
  tank.add(box(0.03, 0.05, 0.36, black, 0.08, 0.12, 0), box(0.03, 0.05, 0.36, black, 0.08, -0.12, 0));
  tank.position.set(-0.21, 0.34, 0);
  father.chest.add(tank);

  const h = father.headSize;
  const mask = new THREE.Group();
  const frame = mesh(new THREE.TorusGeometry(h * 0.62, h * 0.11, 8, 22), black);
  frame.rotation.y = Math.PI / 2;
  frame.scale.set(1.15, 0.72, 1);
  const pane = mesh(new THREE.CircleGeometry(h * 0.6, 22), glass);
  pane.rotation.y = Math.PI / 2;
  pane.scale.set(1.15, 0.72, 1);
  const strap = mesh(new THREE.TorusGeometry(h * 1.02, h * 0.07, 6, 26), black, -h * 0.92, 0, 0);
  strap.rotation.x = Math.PI / 2;
  const snorkel = cylinder(h * 0.09, h * 0.09, h * 1.7, rubber, -h * 0.45, h * 0.55, h * 1.02, 8);
  mask.add(frame, pane, strap, snorkel);
  mask.position.set(h * 0.95, h * 1.12, 0);
  father.head.add(mask);

  const fins = [father.shins.left, father.shins.right].map((shin) => {
    const fin = new THREE.Group();
    const blade = new THREE.Shape();
    blade.moveTo(0, -0.03);
    blade.lineTo(0.5, -0.11);
    blade.quadraticCurveTo(0.56, 0, 0.5, 0.11);
    blade.lineTo(0, 0.05);
    const flat = mesh(new THREE.ExtrudeGeometry(blade, { depth: 0.02, bevelEnabled: false }), rubber);
    flat.rotation.x = -Math.PI / 2;
    fin.add(flat, box(0.14, 0.08, 0.12, black, 0.03, 0.01, -0.02));
    fin.position.set(0.04, -father.shin - 0.04, 0);
    shin.add(fin);
    return fin;
  });

  const torch = new THREE.Group();
  torch.add(cylinder(0.034, 0.034, 0.18, black, 0, -0.04, 0, 10), cylinder(0.055, 0.04, 0.06, steel, 0, -0.15, 0, 12));
  father.hands.right.add(torch);

  // Stowed: the tank stood against the stern, the fins leant on it and the mask hung over its valve.
  const stowed = new THREE.Group();
  stowed.position.set(-1.9, 0.5, -0.24);
  const spare = tank.clone();
  spare.position.set(0, 0.1, 0);
  stowed.add(spare);
  for (const [x, lean] of [
    [0.13, -0.22],
    [0.2, -0.34],
  ] as const) {
    const fin = box(0.11, 0.56, 0.025, rubber, x, 0.08, 0.04);
    fin.rotation.z = lean;
    stowed.add(fin);
  }
  const hung = mesh(new THREE.TorusGeometry(0.075, 0.016, 8, 18), black, 0.02, 0.38, 0.09);
  hung.scale.set(1.15, 0.72, 1);
  stowed.add(hung);
  boat.add(stowed);

  const rope = standard('#d8c08c', { roughness: 1, emissive: '#7a6436', emissiveIntensity: 0.7 });
  const tether = cylinder(0.016, 0.016, 1, rope, 0, 0, 0, 5);
  root.add(tether);
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  const along = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);

  return {
    root,
    set(pose) {
      const { diving, tether: held } = pose.gear;
      stowed.visible = diving < 0.98;
      stowed.scale.setScalar(Math.max(0.001, 1 - diving));
      for (const part of [tank, mask, torch, ...fins]) {
        part.visible = diving > 0.02;
        part.scale.setScalar(Math.max(0.001, diving));
      }
      tether.visible = held > 0.02;
      if (!tether.visible) return;
      const dad = pose.father;
      // From the gunwale to the back of his belt.
      from.set(pose.boat.x - 0.5, pose.boat.y + 0.55, 0.75);
      to.set(dad.x - Math.sin(dad.roll) * 1.05, dad.y + Math.cos(dad.roll) * 1.05, dad.z);
      along.copy(to).sub(from);
      const length = along.length();
      tether.position.copy(from).addScaledVector(along, 0.5);
      tether.quaternion.setFromUnitVectors(up, along.normalize());
      tether.scale.set(held, length, held);
    },
  };
}
