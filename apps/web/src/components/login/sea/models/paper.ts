/** The paper lantern she sends over the sea: thin paper lit from inside, swaying as it drifts. */
import * as THREE from 'three';
import type { Pose } from '../../../../lib/sea/pose';
import { cylinder, glowSprite, mesh, standard } from './materials';

export interface PaperModel {
  root: THREE.Group;
  set(pose: Pose): void;
}

export function makePaper(halo: THREE.Texture): PaperModel {
  const root = new THREE.Group();
  const paper = new THREE.MeshStandardMaterial({ color: '#ffe3b0', emissive: '#ff9a3c', emissiveIntensity: 1.1, transparent: true, opacity: 0.92, side: THREE.DoubleSide, roughness: 1 });
  const shade = mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.42, 16, 1, true), paper);
  const top = mesh(new THREE.SphereGeometry(0.2, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), paper, 0, 0.21, 0);
  top.scale.y = 0.45;
  const frame = standard('#6b4a2a');
  const glow = glowSprite(halo, '#ffab55', 2.2);
  root.add(shade, top, mesh(new THREE.TorusGeometry(0.15, 0.01, 6, 18).rotateX(Math.PI / 2), frame, 0, -0.21, 0), cylinder(0.035, 0.035, 0.05, frame, 0, -0.2, 0, 8), glow);

  return {
    root,
    set(pose) {
      const { x, y, alpha } = pose.weather.paper;
      root.visible = alpha > 0.01;
      if (!root.visible) return;
      root.position.set(x, y + Math.sin(pose.time * 2.1) * 0.08, 0.6);
      root.rotation.z = Math.sin(pose.time * 1.6) * 0.14;
      root.scale.setScalar(Math.max(0.001, alpha));
      (glow.material as THREE.SpriteMaterial).opacity = 0.6 * alpha;
    },
  };
}
