/**
 * Photographed surfaces from ambientCG (textures/LICENSE.md): wood, brick, plaster, roof, rock, sand and cloth. Their
 * colour maps are grey, so that each use tints them its own way. Fetched only with the game.
 */
import * as THREE from 'three';
import brickRelief from '../textures/brick-n.jpg';
import brick from '../textures/brick.webp';
import clothRelief from '../textures/cloth-n.jpg';
import cloth from '../textures/cloth.webp';
import planksRelief from '../textures/planks-n.jpg';
import planks from '../textures/planks.webp';
import plasterRelief from '../textures/plaster-n.jpg';
import plaster from '../textures/plaster.webp';
import rockRelief from '../textures/rock-n.jpg';
import rock from '../textures/rock.jpg';
import roofRelief from '../textures/roof-n.jpg';
import roof from '../textures/roof.webp';
import sandRelief from '../textures/sand-n.jpg';
import sand from '../textures/sand.jpg';
import woodRelief from '../textures/wood-n.jpg';
import wood from '../textures/wood.webp';

const FILES = {
  planks: [planks, planksRelief],
  wood: [wood, woodRelief],
  brick: [brick, brickRelief],
  plaster: [plaster, plasterRelief],
  roof: [roof, roofRelief],
  rock: [rock, rockRelief],
  sand: [sand, sandRelief],
  cloth: [cloth, clothRelief],
} as const;

export type Surface = keyof typeof FILES;

/** What a grey map averages, as light: a material coloured `tint / GREY` averages `tint`. */
const GREY = new THREE.Color().setRGB(0.75, 0.75, 0.75, THREE.SRGBColorSpace).r;

const images = new Map<string, Promise<HTMLImageElement | undefined>>();
const sources = new Map<string, THREE.TextureSource<unknown>>();

/** One picture, uploaded once however many materials lay it. */
function picture(url: string, colour: boolean, repeat: readonly [number, number]): THREE.Texture {
  let image = images.get(url);
  if (!image) {
    image = new THREE.ImageLoader().loadAsync(url).catch(() => undefined);
    images.set(url, image);
  }
  let source = sources.get(url);
  if (!source) {
    source = new THREE.TextureSource(null);
    sources.set(url, source);
  }
  const texture = new THREE.Texture();
  texture.source = source;
  texture.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(...repeat);
  texture.anisotropy = 4;
  void image.then((found) => {
    if (!found) return;
    source.data = found;
    texture.needsUpdate = true;
  });
  return texture;
}

/** Settled once every picture asked for so far has arrived, or failed to. */
export const surfacesReady = (): Promise<unknown> => Promise.all(images.values());

/** The unevenness of a surface alone, to lay over a map painted by hand. */
export const relief = (name: Surface, repeat: readonly [number, number] = [1, 1]): THREE.Texture => picture(FILES[name][1], false, repeat);

export interface Laid extends Omit<THREE.MeshStandardMaterialParameters, 'color' | 'map' | 'normalMap' | 'normalScale'> {
  repeat?: readonly [number, number];
  /** How deep its unevenness looks. */
  bump?: number;
  /** A light of its own, showing the same grain: so that it can still be made out at night. */
  shine?: number;
}

/** A photographed surface that averages `tint`. */
export function surface(name: Surface, tint: THREE.ColorRepresentation, { repeat = [1, 1], bump = 0.8, shine = 0, ...options }: Laid = {}): THREE.MeshStandardMaterial {
  const map = picture(FILES[name][0], true, repeat);
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(tint).multiplyScalar(1 / GREY),
    map,
    normalMap: relief(name, repeat),
    normalScale: new THREE.Vector2(bump, bump),
    roughness: 0.85,
    metalness: 0,
    ...(shine > 0 ? { emissive: new THREE.Color(tint).multiplyScalar(1 / GREY), emissiveMap: map, emissiveIntensity: shine } : {}),
    ...options,
  });
}

/**
 * `geometry` with its texture laid by size, one tile every `metres`, on whichever plane each face turns to: boards and
 * bricks keep their size on a wall of any length. Returns a new geometry if the old one shared its corners.
 */
export function tiled(geometry: THREE.BufferGeometry, metres: number): THREE.BufferGeometry {
  const out = geometry.index ? geometry.toNonIndexed() : geometry;
  const position = out.attributes.position!;
  const uv = new Float32Array(position.count * 2);
  const [a, b, c, normal, edge] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < position.count; i += 3) {
    a.fromBufferAttribute(position, i);
    b.fromBufferAttribute(position, i + 1);
    c.fromBufferAttribute(position, i + 2);
    normal.subVectors(c, b).cross(edge.subVectors(a, b));
    const [x, y, z] = [Math.abs(normal.x), Math.abs(normal.y), Math.abs(normal.z)];
    for (let corner = i; corner < i + 3; corner += 1) {
      a.fromBufferAttribute(position, corner);
      const [u, v] = x >= y && x >= z ? [a.z, a.y] : y >= z ? [a.x, a.z] : [a.x, a.y];
      uv[corner * 2] = u / metres;
      uv[corner * 2 + 1] = v / metres;
    }
  }
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return out;
}
