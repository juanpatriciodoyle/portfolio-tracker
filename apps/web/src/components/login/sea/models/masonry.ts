/**
 * What the lighthouse and its island are built with: shapes gathered by material so that each is drawn in one go, bricks
 * laid round the tower, paint and light that keep the grain of what is under them, and a small bright flame.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { towerRadius } from '../../../../lib/sea/tower';

export interface Batch {
  /** Lays a copy of `shape`, turned (radians, about x, y, then z) and then moved there. */
  add(material: THREE.Material, shape: THREE.BufferGeometry, x?: number, y?: number, z?: number, turn?: readonly [number, number, number]): Batch;
  /** One mesh for each material, added to `parent`, in the order the materials were first used. */
  into(parent: THREE.Object3D): THREE.Mesh[];
}

export function batch(): Batch {
  const laid = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const at = new THREE.Matrix4();
  const turned = new THREE.Euler();
  const out: Batch = {
    add(material, shape, x = 0, y = 0, z = 0, turn = [0, 0, 0]) {
      at.makeRotationFromEuler(turned.set(...turn)).setPosition(x, y, z);
      const shapes = laid.get(material) ?? [];
      shapes.push(shape.clone().applyMatrix4(at));
      laid.set(material, shapes);
      return out;
    },
    into(parent) {
      return [...laid].map(([material, shapes]) => {
        // Indexed shapes and plain ones cannot be merged as they are.
        const plain = shapes.some((shape) => !shape.index);
        const merged = mergeGeometries(plain ? shapes.map((shape) => (shape.index ? shape.toNonIndexed() : shape)) : shapes);
        if (!merged) throw new Error('These shapes cannot be merged');
        const mesh = new THREE.Mesh(merged, material);
        parent.add(mesh);
        return mesh;
      });
    },
  };
  return out;
}

/** The texture of `shape` stretched so that one tile is as long as it is asked to be, whatever its own coordinates ran to. */
export function stretched(shape: THREE.BufferGeometry, across: number, up: number, from = 0): THREE.BufferGeometry {
  const uv = shape.attributes.uv!;
  for (let i = 0; i < uv.count; i += 1) uv.setXY(i, uv.getX(i) * across, from + uv.getY(i) * up);
  return shape;
}

/**
 * Half the tower's shaft between two heights, the half that looks our way or the one behind, with a tile of `metres` laid
 * round it: courses run on from one band to the next.
 */
export function halfShaft(from: number, to: number, front: boolean, metres: number): THREE.BufferGeometry {
  const [top, bottom] = [towerRadius(to), towerRadius(from)];
  const shape = new THREE.CylinderGeometry(top, bottom, to - from, 40, 1, true, front ? -Math.PI / 2 : Math.PI / 2, Math.PI);
  stretched(shape, (Math.PI * (top + bottom)) / 2 / metres, (to - from) / metres, from / metres);
  return shape.translate(0, (from + to) / 2, 0);
}

/**
 * A coat of paint over a photographed surface: of its own light and dark only `through` shows, its relief as before. What
 * is left is the picture's average, which is its smallest copy.
 */
export function painted(material: THREE.MeshStandardMaterial, through: number): THREE.MeshStandardMaterial {
  const share = through.toFixed(2);
  const coat = (map: string, uv: string) => `mix(textureLod(${map}, ${uv}, 16.0).rgb, texture2D(${map}, ${uv}).rgb, ${share})`;
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <map_fragment>', `#ifdef USE_MAP\n  diffuseColor.rgb *= ${coat('map', 'vMapUv')};\n#endif`)
      .replace('#include <emissivemap_fragment>', `#ifdef USE_EMISSIVEMAP\n  totalEmissiveRadiance *= ${coat('emissiveMap', 'vEmissiveMapUv')};\n#endif`);
  };
  material.customProgramCacheKey = () => `painted-${share}`;
  return material;
}

/** Lets a surface's own light follow its vertex colours too, or what is darkened under water would still shine. */
export function dimmed(material: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vColor.rgb;');
  };
  material.customProgramCacheKey = () => `${key}-dimmed`;
  return material;
}

/** The shape of a small flame, its foot at the origin. */
export const flameShape = (): THREE.LatheGeometry =>
  new THREE.LatheGeometry(
    [
      [0, 0],
      [0.013, 0.007],
      [0.017, 0.02],
      [0.012, 0.037],
      [0.004, 0.052],
      [0, 0.062],
    ].map(([x, y]) => new THREE.Vector2(x, y)),
    12,
  );

/** A flame burns as bright as the screen goes, which the lens answers with a glow: for small things only. */
export const flameMaterial = (color: THREE.ColorRepresentation): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ color, toneMapped: false, fog: false });
