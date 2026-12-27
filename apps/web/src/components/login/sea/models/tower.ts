/**
 * The lighthouse tower: outside (`lighthouseOutside`), and opened up, the stair that winds up its back wall
 * (`lighthouseInside`), the lock that hangs before the father on each floor (`locks`) and the lantern in his hand.
 */
import * as THREE from 'three';
import type { Pose } from '../../../../lib/sea/pose';
import { TOWER } from '../../../../lib/sea/tower';
import { PLACES } from '../../../../lib/sea/world';
import { makeInside } from './lighthouseInside';
import { makeOutside } from './lighthouseOutside';
import { makeLocks } from './locks';
import { batch, flameMaterial, flameShape } from './masonry';
import { glowSprite, mesh, standard, type Palette } from './materials';

export interface TowerModel {
  root: THREE.Group;
  set(pose: Pose): void;
}

/** The lantern in his hand: a flame in a glass, in a frame of iron and brass. */
function makeLantern(palette: Palette, halo: THREE.Texture) {
  const root = new THREE.Group();
  root.name = 'lantern';
  // Its own frame would stand between the flame and everything.
  root.userData.noShadow = true;
  const iron = standard('#2b3138', { metalness: 0.6, roughness: 0.5 });
  const brass = standard('#c59a4a', { metalness: 0.8, roughness: 0.3, emissive: '#4a3310' });
  const glass = standard('#ffd99a', { emissive: '#ffc066', emissiveIntensity: 0.8, transparent: true, opacity: 0.4, depthWrite: false, roughness: 0.1 });
  const frame = batch()
    .add(brass, new THREE.CylinderGeometry(0.072, 0.072, 0.022, 14), 0, 0.062, 0)
    .add(brass, new THREE.CylinderGeometry(0.072, 0.078, 0.026, 14), 0, -0.064, 0)
    .add(iron, new THREE.ConeGeometry(0.055, 0.035, 14), 0, 0.09, 0)
    .add(iron, new THREE.TorusGeometry(0.05, 0.007, 6, 16, Math.PI), 0, 0.1, 0);
  for (let i = 0; i < 4; i += 1) {
    const angle = Math.PI / 4 + (i * Math.PI) / 2;
    frame.add(iron, new THREE.CylinderGeometry(0.006, 0.006, 0.11, 5), Math.cos(angle) * 0.06, 0, Math.sin(angle) * 0.06);
  }
  frame.into(root);
  const glow = glowSprite(halo, palette.warm, 0.85);
  root.add(mesh(flameShape(), flameMaterial('#ffe0a0'), 0, -0.048, 0), mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.1, 14), glass), glow);
  return { root, glow };
}

export function makeTower(palette: Palette, halo: THREE.Texture): TowerModel {
  const root = new THREE.Group();
  root.position.set(PLACES.lighthouse, 0, TOWER.z);

  const outside = makeOutside(palette);
  const inside = makeInside(palette, halo);
  const locks = makeLocks(palette, halo);
  const lantern = makeLantern(palette, halo);
  // The lantern is in the tree from the start, so that the sea's clipping reaches it too.
  root.add(outside.stays, outside.front, inside.root, locks.root, lantern.root);
  /** What stands between us and the inside, faded away as it opens. */
  const fading = outside.front.children as THREE.Mesh<THREE.BufferGeometry, THREE.Material>[];

  return {
    root,
    set(pose) {
      const { tower, island, time } = pose;
      const open = tower.cut;
      for (const part of fading) {
        part.material.opacity = 1 - open;
        part.material.depthWrite = open < 0.02;
        // Faded, it must not go on shading what is behind it.
        part.castShadow = open < 0.5;
      }
      outside.front.visible = open < 0.99;
      inside.root.visible = open > 0.01;
      outside.set(island.lit, island.crank);
      inside.set(pose);
      locks.set(pose);

      const { shown, x, y, z } = tower.lantern;
      const flicker = 1 + Math.sin(time * 11) * 0.06 + Math.sin(time * 27) * 0.04;
      lantern.root.visible = shown > 0.01;
      lantern.root.scale.setScalar(Math.max(0.001, shown));
      lantern.root.position.set(x - PLACES.lighthouse, y, z - TOWER.z - island.z);
      lantern.glow.material.opacity = 0.85 * shown * (0.9 + 0.1 * flicker);
    },
  };
}
