/**
 * Low tide: pinnacles of rock standing up from the sea bed to just under the surface, and the wreck lying on it with the
 * chain that catches the boat. Lit, they show through the dark water.
 */
import * as THREE from 'three';
import { bedHeight } from '../../../../lib/sea/ground';
import { skin } from '../../../../lib/sea/hull';
import { lerp } from '../../../../lib/sea/math';
import type { Pose } from '../../../../lib/sea/pose';
import { boulder, box, cylinder, dice, grain, mesh, noise, planks, standard } from './materials';

export interface LowTideModel {
  root: THREE.Group;
  set(pose: Pose): void;
}

/**
 * A pinnacle of rock standing up from the bed: ledged and craggy, its tip just under the water at its lowest. Its foot
 * goes down below the deepest hollow of the bed, and the rubble round it is laid on the bed wherever it stands.
 */
function pinnacle(seed: number, material: THREE.Material): { group: THREE.Group; rubble: THREE.Group } {
  const group = new THREE.Group();
  const rubble = new THREE.Group();
  const tall = 5.7;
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
  const crown = boulder(0.34, Math.floor(random() * 900), material, new THREE.Vector3((noise(seed, (tall / 2 - 0.1) * 0.8, 1) - 0.5) * 0.7, -1.33, (random() - 0.5) * 0.3));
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

  // The wreck: a hull broken open on the bed, its ribs bare, and the stump of its mast where the chain is snagged.
  const wreck = new THREE.Group();
  const timber = standard('#ffffff', { map: planks('#4a3a2a', 9, 61), roughness: 1, side: THREE.DoubleSide, emissive: '#1c2a30', emissiveIntensity: 0.6 });
  const black = standard('#2a2018', { roughness: 1, emissive: '#101a1e', emissiveIntensity: 0.6 });
  const hull = new THREE.BufferGeometry();
  const points: number[] = [];
  const uvs: number[] = [];
  const faces: number[] = [];
  const stations = 18;
  const rings = 10;
  for (let i = 0; i <= stations; i += 1) {
    const s = -1 + (2 * i) / stations;
    for (let j = 0; j <= rings; j += 1) {
      const t = -1 + (2 * j) / rings;
      // Broken open: the far side of the middle is gone.
      const [x, y, z] = skin(s, t > 0.3 && s > -0.35 && s < 0.45 ? 0.3 : t);
      points.push(x * 1.55, y * 1.7, z * 1.6);
      uvs.push((i / stations) * 2, Math.abs(t));
    }
  }
  for (let i = 0; i < stations; i += 1) {
    for (let j = 0; j < rings; j += 1) {
      const a = i * (rings + 1) + j;
      const b = a + rings + 1;
      faces.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  hull.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  hull.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  hull.setIndex(faces);
  hull.computeVertexNormals();
  const body = mesh(hull, timber);
  body.rotation.set(0.42, 0.18, -0.12);
  body.position.y = 0.35;
  wreck.add(body);
  for (let i = 0; i < 6; i += 1) {
    const rib = mesh(new THREE.TorusGeometry(1.05 - Math.abs(i - 2.5) * 0.08, 0.055, 6, 18, Math.PI * 0.7), black, -1.3 + i * 0.55, 0.55, 0.05);
    rib.rotation.set(0, Math.PI / 2, Math.PI * 0.12);
    wreck.add(rib);
  }
  const spar = cylinder(0.07, 0.11, 2.6, black, -1.4, 0.95, -0.4, 8);
  spar.rotation.z = 0.95;
  wreck.add(spar);
  for (const [x, z] of [
    [2.6, 0.5],
    [-2.9, -0.3],
    [3.2, -0.5],
  ] as const) {
    wreck.add(cylinder(0.24, 0.24, 0.5, standard('#4d3926', { roughness: 1, emissive: '#1c2a30', emissiveIntensity: 0.5 }), x, 0.2, z, 12).rotateX(1.1));
  }
  root.add(wreck);
  const fadeWreck = fading(wreck);

  const stump = new THREE.Group();
  stump.add(cylinder(0.1, 0.16, 2.6, black, 0, -1.3, 0, 9), box(0.5, 0.1, 0.1, black, 0, -0.18, 0));
  root.add(stump);
  const fadeStump = fading(stump);

  // The chain, link by link from the stump to the keel.
  const links = 46;
  const iron = standard('#5c636c', { metalness: 0.75, roughness: 0.45, emissive: '#1a2128', emissiveIntensity: 0.8 });
  const link = new THREE.TorusGeometry(0.075, 0.022, 6, 10);
  link.scale(1.55, 1, 1);
  const chain = new THREE.InstancedMesh(link, iron, links);
  chain.frustumCulled = false;
  root.add(chain);
  const fadeChain = fading(chain);
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  const bend = new THREE.Vector3();
  const curve = new THREE.QuadraticBezierCurve3(from, bend, to);
  const at = new THREE.Vector3();
  const along = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const roll = new THREE.Quaternion();
  const matrix = new THREE.Matrix4();
  const one = new THREE.Vector3(1, 1, 1);
  const forward = new THREE.Vector3(1, 0, 0);

  return {
    root,
    set(pose) {
      const { reefs: seen, wreck: lost } = pose.weather;
      reefs.forEach((reef, index) => {
        const { x, alpha, lit } = seen[index]!;
        reef.fade(alpha);
        reef.rock.position.set(x, 0, 0.15);
        reef.rubble.position.y = bedHeight(x, 0.15);
        reef.stone.emissiveIntensity = lit * 0.45;
      });
      fadeWreck(lost.alpha);
      fadeStump(lost.alpha);
      fadeChain(lost.alpha);
      if (lost.alpha <= 0.005) return;
      wreck.position.set(lost.x, bedHeight(lost.x, -0.5), -0.6);
      const snagY = -4.35;
      stump.position.set(lost.snag, snagY, 0.1);
      timber.emissiveIntensity = 0.6 + lost.lit * 1.4;
      // Taut to the keel while it holds the boat; slack on the bed once freed.
      from.set(lost.snag, snagY, 0.2);
      to.set(lerp(lost.snag + 1.6, pose.boat.x, lost.chain), lerp(-5.9, pose.boat.y - 0.45, lost.chain), lerp(0.6, 0.1, lost.chain));
      bend.set((from.x + to.x) / 2, Math.min(from.y, to.y) - lerp(0.1, 0.9, lost.chain), 0.3);
      for (let i = 0; i < links; i += 1) {
        const part = i / (links - 1);
        curve.getPoint(part, at);
        curve.getTangent(part, along);
        turn.setFromUnitVectors(forward, along.normalize());
        roll.setFromAxisAngle(forward, i % 2 ? Math.PI / 2 : 0);
        matrix.compose(at, turn.multiply(roll), one);
        chain.setMatrixAt(i, matrix);
      }
      chain.instanceMatrix.needsUpdate = true;
    },
  };
}
