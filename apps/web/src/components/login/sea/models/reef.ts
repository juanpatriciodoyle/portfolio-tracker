/**
 * Low tide: pinnacles of rock standing up from the sea bed, their tips just under the surface at its highest and clear of
 * it as the sea draws back. Lit, they show through the dark water.
 */
import * as THREE from 'three';
import { bedHeight } from '../../../../lib/sea/ground';
import type { Pose } from '../../../../lib/sea/pose';
import { REEF } from '../../../../lib/sea/threats/reef';
import { boulder, dice, grain, mesh, noise, standard } from './materials';

export interface LowTideModel {
  root: THREE.Group;
  set(pose: Pose): void;
}

/**
 * A pinnacle of rock standing up from the bed: ledged and craggy, its tip at `REEF.tip`. Its foot
 * goes down below the deepest hollow of the bed, and the rubble round it is laid on the bed wherever it stands.
 */
function pinnacle(seed: number, material: THREE.Material): { group: THREE.Group; rubble: THREE.Group } {
  const group = new THREE.Group();
  const rubble = new THREE.Group();
  const tall = 6;
  const geometry = new THREE.CylinderGeometry(0.24, 1.25, tall, 44, 56);
  const position = geometry.attributes.position!;
  const shade = new Float32Array(position.count * 3);
  const point = new THREE.Vector3();
  for (let i = 0; i < position.count; i += 1) {
    point.fromBufferAttribute(position, i);
    const angle = Math.atan2(point.z, point.x);
    // Noise on the circle, so there is no seam where it closes.
    const [c, n] = [Math.cos(angle), Math.sin(angle)];
    const lump = noise(c * 1.7 + seed, point.y * 1.1, n * 1.7) - 0.5;
    const ledge = noise(c * 2.3, point.y * 3.4 + seed, n * 2.3) - 0.5;
    const grit = noise(c * 7, point.y * 8, n * 7 + seed) - 0.5;
    const scale = 1 + lump * 0.9 + ledge * 0.55 + grit * 0.2;
    const sway = (noise(seed, point.y * 0.8, 1) - 0.5) * 0.7;
    position.setXYZ(i, point.x * scale + sway, point.y + grit * 0.12, point.z * scale * 0.8);
    shade.fill(0.75 + ledge * 0.9 + grit * 0.5, i * 3, i * 3 + 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(shade, 3));
  geometry.computeVertexNormals();
  group.add(mesh(geometry, material, 0, -6.9 + tall / 2, 0));
  const random = dice(seed);
  // Its crown, where the pillar leans.
  const crown = boulder(0.34, Math.floor(random() * 900), material, new THREE.Vector3((noise(seed, (tall / 2 - 0.1) * 0.8, 1) - 0.5) * 0.7, REEF.tip - 0.25, (random() - 0.5) * 0.3));
  group.add(crown);
  // The rubble at its foot, measured from the bed under it.
  for (const [x, radius] of [
    [-1.1, 0.7],
    [1.15, 0.55],
    [0.2, 0.8],
  ] as const) {
    const rock = boulder(radius, Math.floor(random() * 900), material, new THREE.Vector3(x, radius * 0.2, (random() - 0.5) * 0.5));
    rock.rotation.y = random() * 6;
    rubble.add(rock);
  }
  group.add(rubble);
  return { group, rubble };
}

/** Everything of a group, faded together. */
function fading(root: THREE.Object3D): (alpha: number) => void {
  const materials = new Set<THREE.Material>();
  root.traverse((part) => {
    const material = (part as THREE.Mesh).material as THREE.Material | undefined;
    if (material) materials.add(material);
  });
  for (const material of materials) material.transparent = true;
  return (alpha) => {
    root.visible = alpha > 0.005;
    for (const material of materials) material.opacity = alpha;
  };
}

export function makeLowTide(): LowTideModel {
  const root = new THREE.Group();

  const reefs = [0, 1, 2].map((index) => {
    const stone = standard('#5f6975', { map: grain('#c4c2bc', 51 + index, 2000, [2, 4]), roughness: 1, vertexColors: true, flatShading: true, emissive: '#23384a', emissiveIntensity: 0 });
    const { group: rock, rubble } = pinnacle(71 + index * 13, stone);
    root.add(rock);
    return { rock, rubble, stone, fade: fading(rock) };
  });

  return {
    root,
    set(pose) {
      const { reefs: seen } = pose.weather;
      reefs.forEach((reef, index) => {
        const { x, alpha, lit } = seen[index]!;
        reef.fade(alpha);
        reef.rock.position.set(x, 0, 0.15);
        reef.rubble.position.y = bedHeight(x, 0.15);
        reef.stone.emissiveIntensity = lit * 0.45;
      });
    },
  };
}
