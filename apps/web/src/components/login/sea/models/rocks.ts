/** Lumps of bedded rock. */
import * as THREE from 'three';
import { noise, smooth } from '../../../../lib/sea/math';

/**
 * A lump broken along its beds: broad bulges, ledges and grit, its `stone` colour painted on its corners, darker where it
 * is wet and under water. `height` is where its middle will lie. Like `boulder`, its sole is at least `ROCK_SOLE` radii
 * down.
 */
export function crag(radius: number, seed: number, detail: number, height: number, stone: THREE.Color): THREE.BufferGeometry {
  const geometry = new THREE.IcosahedronGeometry(radius, detail);
  const position = geometry.attributes.position!;
  const shade = new Float32Array(position.count * 3);
  const point = new THREE.Vector3();
  for (let i = 0; i < position.count; i += 1) {
    point.fromBufferAttribute(position, i).normalize();
    const broad = noise(point.x * 1.6 + seed, point.y * 1.6, point.z * 1.6);
    const ledge = Math.abs(noise(point.x * 3.3, point.y * 5.5 + seed, point.z * 3.3) - 0.5);
    const grit = noise(point.x * 9, point.y * 9, point.z * 9 + seed);
    // Beds lying a little off the level, some standing proud of the rest: sideways only, so that the sole stays.
    const bed = smooth(0.4, 0.6, noise(seed + 0.5, (point.y + point.x * 0.18) * 6, 0.5));
    point.multiplyScalar(radius * (0.66 + broad * 0.7 - ledge * 0.28 + grit * 0.06));
    point.x *= 0.92 + bed * 0.18;
    point.z *= 0.92 + bed * 0.18;
    point.y *= 0.72;
    position.setXYZ(i, point.x, point.y, point.z);
    const up = point.y + height;
    const wet = 1 - 0.3 * (1 - smooth(0.05, 0.3, Math.abs(up)));
    const deep = 1 - smooth(0.05, 1.65, -up) * 0.9;
    const tone = (0.8 + grit * 0.45 - ledge * 0.35 + bed * 0.08) * wet * deep;
    shade.set([stone.r * tone, stone.g * tone, stone.b * tone], i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(shade, 3));
  geometry.computeVertexNormals();
  return geometry;
}
