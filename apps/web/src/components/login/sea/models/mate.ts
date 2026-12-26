/** The mate: a gourd with its yerba and metal straw, and the flask the water comes from. */
import * as THREE from 'three';
import type { Pose } from '../../../../lib/sea/pose';
import { cylinder, mesh, standard } from './materials';

export interface MateModel {
  root: THREE.Group;
  set(pose: Pose): void;
}

export function makeMate(): MateModel {
  const root = new THREE.Group();
  const calabash = standard('#8a5a32', { roughness: 0.55, emissive: '#8a5a32', emissiveIntensity: 0.18 });
  const silver = standard('#cfd6dd', { metalness: 0.85, roughness: 0.3, emissive: '#5a636c', emissiveIntensity: 0.4 });
  const yerba = standard('#6d8a3a', { roughness: 1, emissive: '#6d8a3a', emissiveIntensity: 0.2 });
  const gourd = new THREE.Group();
  const belly = mesh(new THREE.SphereGeometry(0.068, 16, 12), calabash);
  belly.scale.set(1, 1.12, 1);
  gourd.add(belly, cylinder(0.052, 0.058, 0.04, calabash, 0, 0.066, 0, 16), mesh(new THREE.TorusGeometry(0.052, 0.008, 8, 20).rotateX(Math.PI / 2), silver, 0, 0.087, 0));
  gourd.add(cylinder(0.046, 0.046, 0.01, yerba, 0, 0.083, 0, 16));
  const straw = cylinder(0.008, 0.008, 0.16, silver, 0.035, 0.13, 0.01, 6);
  straw.rotation.z = -0.42;
  gourd.add(straw);
  const flask = new THREE.Group();
  const steel = standard('#45606a', { metalness: 0.6, roughness: 0.4, emissive: '#1f2d33', emissiveIntensity: 0.6 });
  flask.add(cylinder(0.055, 0.058, 0.26, steel, 0, 0, 0, 16), cylinder(0.035, 0.055, 0.05, silver, 0, 0.155, 0, 16), cylinder(0.022, 0.022, 0.035, silver, 0, 0.195, 0, 10));
  root.add(gourd, flask);

  return {
    root,
    set(pose) {
      const { mate } = pose;
      gourd.visible = mate.shown > 0.02;
      gourd.position.set(mate.x, mate.y, mate.z);
      gourd.scale.setScalar(Math.max(0.001, mate.shown));
      flask.visible = mate.flask > 0.02;
      flask.position.set(mate.potX, mate.potY + 0.08, mate.potZ);
      // Tipped across, over the gourd in his other hand.
      flask.rotation.x = Math.cos(pose.boat.yaw) * 1.1 * mate.flask;
      flask.scale.setScalar(Math.max(0.001, mate.flask));
    },
  };
}
