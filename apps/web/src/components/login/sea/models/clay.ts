/**
 * The clay the people are made of: their shapes as `scripts/sculpt-people.mjs` left them in `clay.bin`, and the soft,
 * dully shining material they are drawn with.
 */
import * as THREE from 'three';
import url from './clay.bin?url';
import { CLAY, UNIT, type Clay, type ClayHeader, type ClayPart, type Sculpted } from './clayShape';

let opened: { header: ClayHeader; data: ArrayBuffer } | null = null;

/** The file is our own and built with the game: it is read once and trusted. */
export function openClay(file: ArrayBuffer): void {
  const long = new DataView(file).getUint32(4, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 8, long))) as ClayHeader;
  opened = { header, data: file.slice(8 + long + ((4 - (long % 4)) % 4)) };
}

/** Fetches the clay, once. Nobody can be made of it before this settles. */
export async function loadClay(): Promise<void> {
  if (opened) return;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`The clay did not arrive: ${response.status}`);
  openClay(await response.arrayBuffer());
}

function open(): { header: ClayHeader; data: ArrayBuffer } {
  if (!opened) throw new Error('The clay has not been loaded');
  return opened;
}

export function sculpted(kind: Sculpted): NonNullable<ClayHeader['people'][Sculpted]> {
  return open().header.people[kind]!;
}

export function clayGeometry(part: ClayPart, colors: Record<Clay, THREE.Color>): THREE.BufferGeometry {
  const { data } = open();
  const { vertices, indices, at } = part;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(new Int16Array(data, at.position, vertices * 3), (value) => value * UNIT), 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(data, at.normal, vertices * 3), 3, true));
  const materials = new Uint8Array(data, at.material, vertices);
  const painted = new Float32Array(vertices * 3);
  materials.forEach((material, index) => colors[CLAY[material]!].toArray(painted, index * 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(painted, 3));
  geometry.setIndex(new THREE.BufferAttribute(new Uint16Array(data, at.index, indices), 1));
  if (at.joints !== undefined && at.weights !== undefined) {
    // Four of each are what the shader reads; two are used.
    const [joints, weights] = [new Uint16Array(vertices * 4), new Float32Array(vertices * 4)];
    const [from, share] = [new Uint8Array(data, at.joints, vertices * 2), new Uint8Array(data, at.weights, vertices * 2)];
    for (let i = 0; i < vertices; i += 1) {
      joints.set([from[i * 2]!, from[i * 2 + 1]!], i * 4);
      weights.set([share[i * 2]! / 255, share[i * 2 + 1]! / 255], i * 4);
    }
    geometry.setAttribute('skinIndex', new THREE.BufferAttribute(joints, 4));
    geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
  }
  return geometry;
}

/** How much every figure glows of its own, so that the night never swallows it. */
const LIFT = 0.07;

/** One piece of clay of a single colour. */
export function clay(color: THREE.ColorRepresentation, lift = LIFT): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.56, metalness: 0, emissive: color, emissiveIntensity: lift });
}

/** Clay painted vertex by vertex, each colour lifted by itself. */
export function paintedClay(): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.56, metalness: 0, emissive: '#ffffff', emissiveIntensity: LIFT });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vColor.rgb;');
  };
  material.customProgramCacheKey = () => 'painted-clay';
  return material;
}
