/**
 * Stone: rocks worn round by the water and broken along flat faces, for the shore, the hearth and the sea bed.
 */
import * as THREE from 'three';
import { mergeVertices, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { noise, smooth } from '../../../../lib/sea/math';
import { dice } from './materials';
import { tiled } from './surfaces';

/** The flat faces a rock has broken along, and the turn (radians) at which two faces show an edge between them. */
const BREAKS = 9;
const CREASE = 0.5;

/**
 * A rock of about `radius`, broad side down, darker in its hollows (vertex colours). Its sole is at least `ROCK_SOLE`
 * radii below its middle, as `restingAt` counts on. One tile of its picture covers `metres`.
 */
export function rockShape(radius: number, seed: number, detail = 6, metres = 0.9): THREE.BufferGeometry {
  const ball = new THREE.IcosahedronGeometry(1, detail);
  ball.deleteAttribute('normal');
  ball.deleteAttribute('uv');
  const geometry = mergeVertices(ball);
  const random = dice(seed);
  const breaks = Array.from({ length: BREAKS }, () => ({ way: new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).normalize(), at: 0.68 + random() * 0.28 }));
  const position = geometry.attributes.position!;
  const colours = new Float32Array(position.count * 3);
  const point = new THREE.Vector3();
  for (let i = 0; i < position.count; i += 1) {
    point.fromBufferAttribute(position, i).normalize();
    const broad = noise(point.x * 1.7 + seed, point.y * 1.7, point.z * 1.7);
    const grit = noise(point.x * 6, point.y * 6 + seed, point.z * 6);
    point.multiplyScalar(0.8 + broad * 0.48);
    let broken = 0;
    for (const { way, at } of breaks) {
      const over = point.dot(way) - at;
      if (over <= 0) continue;
      point.addScaledVector(way, -over * 0.92);
      broken += over;
    }
    point.multiplyScalar(1 + (grit - 0.5) * 0.11);
    point.y *= 0.72;
    position.setXYZ(i, point.x, point.y, point.z);
    colours.fill(0.78 + grit * 0.5 - Math.min(0.12, broken * 0.3), i * 3, i * 3 + 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  // At a radius of one: the creases are found to the hundredth, too coarse for a pebble at its own size.
  const creased = toCreasedNormals(geometry, CREASE);
  creased.scale(radius, radius, radius);
  return tiled(creased, metres);
}

/** Darkens what of a shaded shape lies under still water, the deeper the more. `geometry` is where it will lie. */
export function submerged(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const position = geometry.attributes.position!;
  const colour = geometry.attributes.color!;
  for (let i = 0; i < position.count; i += 1) {
    const light = 1 - smooth(0.05, 1.65, -position.getY(i)) * 0.9;
    colour.setXYZ(i, colour.getX(i) * light, colour.getY(i) * light, colour.getZ(i) * light);
  }
  return geometry;
}
