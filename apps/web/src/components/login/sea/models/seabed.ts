/**
 * The bottom of the sea: sand in low dunes with rocks, pebbles and small fish going round. Deep in the dark,
 * it is mostly guessed at until a light falls on it.
 */
import * as THREE from 'three';
import { BED_ROCKS, bedHeight, restingAt } from '../../../../lib/sea/ground';
import { smooth } from '../../../../lib/sea/math';
import type { Pose } from '../../../../lib/sea/pose';
import { caustics, dice, mesh, noise } from './materials';
import { rockShape } from './stone';
import { surface } from './surfaces';

export interface SeaBedModel {
  root: THREE.Group;
  set(pose: Pose): void;
}

const WIDE = { from: -48, to: 192 } as const;

function sand(time: { value: number }): THREE.Mesh {
  const geometry = new THREE.PlaneGeometry(WIDE.to - WIDE.from, 32, 320, 48);
  geometry.rotateX(-Math.PI / 2);
  const position = geometry.attributes.position!;
  const colors = new Float32Array(position.count * 3);
  const uv = geometry.attributes.uv!;
  const pale = new THREE.Color('#8d7f62');
  const dark = new THREE.Color('#4b4c42');
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i) + (WIDE.from + WIDE.to) / 2;
    const z = position.getZ(i) - 11.4;
    // Its near edge drops away out of sight.
    position.setXYZ(i, x, z > 2.3 ? -16 : bedHeight(x, z) - 0.03, Math.min(z, 2.4));
    uv.setXY(i, x / 2.6, z / 2.6);
    const patch = noise(x * 0.5, z * 0.7, 4);
    // Lost in the dark the further off it lies.
    const off = 0.25 + 0.75 * smooth(-22, -3, z);
    // Broad patches alone: anything finer than the mesh would crumple it, and the sand's grain is in its picture.
    dark.clone().lerp(pale, patch).multiplyScalar((0.82 + noise(x * 1.3, z * 1.3, 8) * 0.36) * 0.6 * off).toArray(colors, i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return mesh(geometry, caustics(surface('sand', '#ffffff', { vertexColors: true, roughness: 1, bump: 1.2 }), time, 0.55));
}

/** Small stones strewn over the sand. */
const PEBBLES = 320;

function boulders(time: { value: number }): THREE.Group {
  const group = new THREE.Group();
  const material = caustics(surface('rock', '#5f656b', { vertexColors: true, roughness: 0.95, bump: 1.3 }), time, 0.5);
  // Three shapes are enough, turned and sized differently. Shaded as if dry: the water in front of them does the rest.
  const shapes = [11, 47, 96].map((seed) => rockShape(1, seed, 6, 0.8));
  const random = dice(29);
  const turn = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  shapes.forEach((shape, kind) => {
    const mine = BED_ROCKS.filter((_, index) => index % shapes.length === kind);
    const out = new THREE.InstancedMesh(shape, material, mine.length);
    mine.forEach((rock, index) => {
      turn.setFromAxisAngle(up, random() * Math.PI * 2);
      const at = new THREE.Vector3(rock.x, restingAt(rock, bedHeight), rock.z);
      out.setMatrixAt(index, new THREE.Matrix4().compose(at, turn, new THREE.Vector3(rock.radius, rock.radius, rock.radius)));
    });
    out.frustumCulled = false;
    group.add(out);
  });
  const pebbles = new THREE.InstancedMesh(rockShape(1, 63, 1, 0.8), material, PEBBLES);
  for (let index = 0; index < PEBBLES; index += 1) {
    // Most of them near at hand, where the lantern reaches.
    const x = 8 + random() * 148;
    const z = -9 + random() ** 0.6 * 10.6;
    // Only grit along the crab's path, or it would walk through them.
    const radius = (0.04 + random() ** 3 * 0.16) * (Math.abs(z - 0.3) < 0.45 ? 0.35 : 1);
    turn.setFromAxisAngle(up, random() * Math.PI * 2);
    const at = new THREE.Vector3(x, bedHeight(x, z) + radius * 0.2, z);
    pebbles.setMatrixAt(index, new THREE.Matrix4().compose(at, turn, new THREE.Vector3(radius, radius, radius)));
  }
  pebbles.frustumCulled = false;
  group.add(pebbles);
  return group;
}

/** Small schools going round in the middle water. */
const SCHOOLS = [
  { x: 18, y: -3.6, z: -1.6 },
  { x: 41, y: -4.4, z: -0.4 },
  { x: 66, y: -3.4, z: -2.4 },
  { x: 89, y: -4.2, z: -1 },
  { x: 112, y: -3.8, z: -2 },
  { x: 134, y: -3.5, z: -1.4 },
] as const;
const FISH = 14;

export function makeSeaBed(): SeaBedModel {
  const root = new THREE.Group();
  const time = { value: 0 };
  root.add(sand(time), boulders(time));

  const body = new THREE.SphereGeometry(0.1, 8, 6);
  body.scale(1.7, 0.75, 0.4);
  const scales = new THREE.MeshStandardMaterial({ color: '#a9bccb', metalness: 0.5, roughness: 0.35, emissive: '#3d5566', emissiveIntensity: 0.45 });
  const tail = new THREE.ConeGeometry(0.075, 0.11, 3);
  tail.rotateZ(-Math.PI / 2);
  tail.scale(1, 1, 0.25);
  tail.translate(-0.2, 0, 0);
  const bodies = new THREE.InstancedMesh(body, scales, SCHOOLS.length * FISH);
  const tails = new THREE.InstancedMesh(tail, scales, SCHOOLS.length * FISH);
  bodies.frustumCulled = tails.frustumCulled = false;
  root.add(bodies, tails);

  const random = dice(57);
  const spots = Array.from({ length: SCHOOLS.length * FISH }, () => ({ along: (random() - 0.5) * 2.4, up: (random() - 0.5) * 1.1, deep: (random() - 0.5) * 1.2, beat: random() * 6, size: 0.7 + random() * 0.6 }));
  const at = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const place = new THREE.Vector3();
  const size = new THREE.Vector3();

  return {
    root,
    set(pose) {
      time.value = pose.time % 600;
      spots.forEach((spot, index) => {
        const school = SCHOOLS[Math.floor(index / FISH)]!;
        const round = pose.time * 0.17 + Math.floor(index / FISH) * 1.9;
        // They swim to and fro, turning at each end.
        const x = school.x + Math.sin(round) * 5 + spot.along;
        const heading = Math.cos(round) > 0 ? 0 : Math.PI;
        const turned = Math.min(1, Math.abs(Math.cos(round)) * 5);
        turn.setFromAxisAngle(up, heading + (heading === 0 ? 1 : -1) * (1 - turned) * 1.3 + Math.sin(pose.time * 9 + spot.beat) * 0.12);
        place.set(x, school.y + spot.up + Math.sin(pose.time * 0.8 + spot.beat) * 0.12, school.z + spot.deep);
        size.setScalar(spot.size);
        at.compose(place, turn, size);
        bodies.setMatrixAt(index, at);
        tails.setMatrixAt(index, at);
      });
      bodies.instanceMatrix.needsUpdate = tails.instanceMatrix.needsUpdate = true;
    },
  };
}
