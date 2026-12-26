/** A fallen star afloat, and the white light round the boat once they have caught it. */
import * as THREE from 'three';
import type { Pose } from '../../../../lib/sea/pose';
import { glowSprite, mesh, standard } from './materials';

export interface StarModel {
  root: THREE.Group;
  set(pose: Pose): void;
}

export function makeStar(halo: THREE.Texture): StarModel {
  const root = new THREE.Group();
  const heart = standard('#ffffff', { emissive: '#eef4ff', emissiveIntensity: 3 });
  const core = mesh(new THREE.OctahedronGeometry(0.075, 0), heart);
  const near = glowSprite(halo, '#e9f1ff', 1.3);
  const far = glowSprite(halo, '#a9c6ff', 4.6);
  const light = new THREE.PointLight('#e4ecff', 0, 9, 1.4);
  const star = new THREE.Group();
  star.add(core, near, far, light);
  // Once caught, its light is all round the boat.
  const around = glowSprite(halo, '#eaf2ff', 9);
  const lamp = new THREE.PointLight('#f1f5ff', 0, 16, 1.1);
  root.add(star, around, lamp);

  return {
    root,
    set(pose) {
      const { glow, held, x, y } = pose.star;
      star.visible = glow > 0.01;
      star.position.set(x, y, 0.35);
      const beat = 0.92 + 0.08 * Math.sin(pose.time * 6);
      core.scale.setScalar(Math.max(0.001, glow));
      core.rotation.set(pose.time * 1.3, pose.time * 2.1, 0);
      (near.material as THREE.SpriteMaterial).opacity = glow * beat;
      (far.material as THREE.SpriteMaterial).opacity = glow * 0.34 * beat;
      light.intensity = 14 * glow;
      around.visible = held > 0.01;
      around.position.set(pose.boat.x, pose.boat.y + 1.5, 0.2);
      (around.material as THREE.SpriteMaterial).opacity = held * 0.26 * beat;
      lamp.position.set(pose.boat.x, pose.boat.y + 2.6, 1.2);
      lamp.intensity = 10 * held;
    },
  };
}
