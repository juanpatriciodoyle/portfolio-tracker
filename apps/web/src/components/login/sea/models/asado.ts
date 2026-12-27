/**
 * The asado: a whole side of beef ribs on an iron cross, stood behind the fire and leaning over it, bones towards the
 * flames and us. It browns through the trip and its fat drips into the embers.
 */
import * as THREE from 'three';
import { noise } from '../../../../lib/sea/math';
import { cylinder, dice, glowSprite, mesh, standard } from './materials';

export interface AsadoModel {
  root: THREE.Group;
  /** `up` 0 is taken in, 1 on the fire; `turn` its turn about the stake; `roast` 0 raw to 1 done. */
  set(up: number, turn: number, roast: number, time: number): void;
}

export const RIBS = 13;
/** The rack across, and from where to where it hangs on the cross, in metres. */
export const RACK = { wide: 0.92, from: 0.56, to: 1.28, thick: 0.07 } as const;

/** Meat and bone take their browning as one tint over the raw colours, and glow by the colour they end up. */
function cooked(roughness: number): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness: 0, emissive: '#ffffff', emissiveIntensity: 0.07 });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= diffuseColor.rgb;');
  };
  material.customProgramCacheKey = () => 'cooked';
  return material;
}

function painted(geometry: THREE.BufferGeometry, colour: (x: number, y: number, z: number) => THREE.Color): THREE.BufferGeometry {
  const at = geometry.attributes.position!;
  const colours = new Float32Array(at.count * 3);
  for (let i = 0; i < at.count; i += 1) colour(at.getX(i), at.getY(i), at.getZ(i)).toArray(colours, i * 3);
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  return geometry;
}

/** The way each rib runs down the rack: every one curves a little, and they fan out towards the bottom. */
function ribPath(i: number, random: () => number): THREE.CatmullRomCurve3 {
  const part = i / (RIBS - 1) - 0.5;
  const x = part * (RACK.wide - 0.13);
  const front = RACK.thick / 2;
  const lean = part * 0.075 + (random() - 0.5) * 0.016;
  const bow = 0.028 + (random() - 0.5) * 0.012;
  const tall = RACK.to - RACK.from;
  return new THREE.CatmullRomCurve3([
    new THREE.Vector3(x - lean * 0.35 - bow * 0.6, RACK.to - 0.085, front - 0.018),
    new THREE.Vector3(x - lean * 0.1 + bow * 0.35, RACK.to - tall * 0.33, front + 0.002),
    new THREE.Vector3(x + lean * 0.4 + bow, RACK.to - tall * 0.63, front + 0.004),
    new THREE.Vector3(x + lean + bow * 0.55, RACK.from + 0.045, front - 0.002),
    new THREE.Vector3(x + lean * 1.3 + bow * 0.1, RACK.from - 0.03 - random() * 0.025, front - 0.012),
  ]);
}

/** The meat: a slab with rounded, ragged edges, marbled, capped with fat and hollowed in the shade of each rib. */
function slab(ribs: THREE.CatmullRomCurve3[]): THREE.BufferGeometry {
  const [across, up] = [96, 40];
  const geometry = new THREE.BoxGeometry(1, 1, 1, across, up, 2);
  const at = geometry.attributes.position!;
  const tall = RACK.to - RACK.from;
  for (let i = 0; i < at.count; i += 1) {
    const [u, v, w] = [at.getX(i) * 2, at.getY(i) * 2, at.getZ(i) * 2];
    // Thinner towards its edges, which waver; a little narrower at the bottom than the top.
    const soft = Math.sqrt(Math.max(0, 1 - u ** 8 * 0.85)) * Math.sqrt(Math.max(0, 1 - v ** 8 * 0.85));
    const wide = (RACK.wide / 2) * (0.93 + 0.07 * v) + (noise(v * 4, u * 2, 5) - 0.5) * 0.04 * Math.abs(u);
    const x = u * wide;
    const y = (RACK.from + RACK.to) / 2 + (v * tall) / 2 + (noise(x * 9, v, 8) - 0.5) * 0.032 * Math.abs(v);
    const z = (w * soft * RACK.thick) / 2 + (noise(x * 11, y * 11, 3) - 0.5) * 0.022;
    at.setXYZ(i, x, y, z);
  }
  geometry.computeVertexNormals();
  const lines = ribs.map((curve) => curve.getPoints(24));
  const red = new THREE.Color('#66281f');
  const deep = new THREE.Color('#3a1612');
  const fat = new THREE.Color('#a88c62');
  const out = new THREE.Color();
  return painted(geometry, (x, y, z) => {
    out.copy(deep).lerp(red, noise(x * 18, y * 18, z * 16));
    // Fat along the top and in veins through it.
    const cap = THREE.MathUtils.smoothstep(y + (noise(x * 13, 2, 0) - 0.5) * 0.07, RACK.to - 0.1, RACK.to - 0.06);
    const vein = THREE.MathUtils.smoothstep(noise(x * 9, y * 26, z * 5 + 4), 0.68, 0.8);
    out.lerp(fat, Math.max(cap, vein * 0.6));
    if (z > 0) {
      let near = Infinity;
      for (const line of lines) for (const point of line) near = Math.min(near, Math.hypot(point.x - x, point.y - y));
      out.multiplyScalar(0.5 + 0.5 * THREE.MathUtils.smoothstep(near, 0.018, 0.036));
    }
    return out;
  });
}

/** One rib: a tapering bone proud of the meat, sawn off where it pokes out below. */
function rib(curve: THREE.CatmullRomCurve3): THREE.BufferGeometry {
  const [along, round] = [24, 9];
  const tube = new THREE.TubeGeometry(curve, along, 0.017, round, false);
  const at = tube.attributes.position!;
  const middle = new THREE.Vector3();
  const point = new THREE.Vector3();
  for (let i = 0; i <= along; i += 1) {
    curve.getPointAt(i / along, middle);
    // Slimmer at the neck, broad in the blade, slimmer again at the end.
    const thick = 0.75 + 0.45 * Math.sin(Math.PI * (0.12 + 0.76 * (i / along)));
    for (let k = 0; k <= round; k += 1) {
      const v = i * (round + 1) + k;
      point.fromBufferAttribute(at, v).sub(middle).multiplyScalar(thick);
      point.z *= 0.8;
      point.add(middle);
      at.setXYZ(v, point.x, point.y, point.z);
    }
  }
  const end = curve.getPointAt(1);
  const sawn = new THREE.SphereGeometry(0.0158, 10, 6);
  sawn.scale(1, 0.4, 0.82);
  sawn.translate(end.x, end.y, end.z);
  const bone = new THREE.Color('#bfa97e');
  const gristle = new THREE.Color('#8d6a40');
  const marrow = new THREE.Color('#7b5236');
  const out = new THREE.Color();
  const shaft = (x: number, y: number, z: number) => out.copy(bone).lerp(gristle, THREE.MathUtils.smoothstep(noise(x * 34, y * 14, z * 34), 0.45, 0.75));
  const cut = (x: number, _y: number, z: number) => out.copy(bone).lerp(marrow, 1 - THREE.MathUtils.smoothstep(Math.hypot(x - end.x, z - end.z), 0.006, 0.012));
  return mergeGeometries([painted(tube, shaft), painted(sawn, cut)]);
}

/** Positions, normals and colours of several indexed geometries as one. */
function mergeGeometries(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'color']) {
    const values = parts.flatMap((part) => Array.from(part.attributes[name]!.array as Float32Array));
    merged.setAttribute(name, new THREE.Float32BufferAttribute(values, 3));
  }
  let base = 0;
  const index = parts.flatMap((part) => {
    const out = Array.from(part.index!.array, (v) => v + base);
    base += part.attributes.position!.count;
    part.dispose();
    return out;
  });
  merged.setIndex(index);
  return merged;
}

export function makeAsado(halo: THREE.Texture): AsadoModel {
  const root = new THREE.Group();
  // Leaning forward over the fire.
  const lean = new THREE.Group();
  lean.rotation.x = 0.2;
  root.add(lean);
  const cross = new THREE.Group();
  lean.add(cross);

  const iron = standard('#3a3d42', { metalness: 0.7, roughness: 0.42, emissive: '#14161a', emissiveIntensity: 0.8 });
  const bar = (length: number, y: number) => {
    const rod = cylinder(0.018, 0.018, length, iron, 0, y, -RACK.thick / 2 - 0.015, 8);
    rod.rotation.z = Math.PI / 2;
    return rod;
  };
  cross.add(cylinder(0.024, 0.03, 1.55, iron, 0, 0.72, -RACK.thick / 2 - 0.02, 8));
  cross.add(bar(RACK.wide + 0.1, RACK.from + 0.08), bar(RACK.wide + 0.1, RACK.to - 0.05));
  // Hooks of wire over the meat at the four corners.
  for (const x of [-1, 1]) {
    for (const y of [RACK.from + 0.08, RACK.to - 0.05]) {
      const hook = mesh(new THREE.TorusGeometry(0.058, 0.008, 6, 16, Math.PI), iron, x * (RACK.wide / 2 - 0.02), y, -0.008);
      hook.rotation.y = Math.PI / 2;
      hook.rotation.x = -Math.PI / 2;
      cross.add(hook);
    }
  }

  const meat = cooked(0.5);
  const bone = cooked(0.42);
  const random = dice(45);
  const paths = Array.from({ length: RIBS }, (_, i) => ribPath(i, random));
  cross.add(mesh(slab(paths), meat));
  cross.add(mesh(mergeGeometries(paths.map(rib)), bone));

  // Fat falling into the embers, and the lick of flame where it lands.
  const amber = standard('#ffd27a', { emissive: '#ffae3c', emissiveIntensity: 1.6 });
  const drops = [-0.26, 0.05, 0.31].map((x) => {
    const drop = mesh(new THREE.SphereGeometry(0.011, 6, 6), amber);
    const flare = glowSprite(halo, '#ffb347', 0.22);
    root.add(drop, flare);
    return { x, drop, flare };
  });

  const raw = new THREE.Color('#ffffff');
  const crust = new THREE.Color('#8a5630');
  const golden = new THREE.Color('#b98a56');

  return {
    root,
    set(up, turn, roast, time) {
      root.visible = up > 0.02;
      root.scale.setScalar(Math.max(0.001, up));
      cross.rotation.y = turn;
      meat.color.copy(raw).lerp(crust, roast);
      bone.color.copy(raw).lerp(golden, roast);
      drops.forEach(({ x, drop, flare }, i) => {
        // Faster as it cooks. From the foot of the rack, which leans out over the fire, down to the embers.
        const fall = (time * (0.45 + i * 0.07) + i * 0.37) % 1;
        const depth = fall / 0.22;
        const [top, z] = [RACK.from - 0.03, Math.sin(0.2) * RACK.from];
        drop.visible = roast > 0.12 && depth < 1;
        drop.position.set(x, top - (top - 0.08) * depth * depth, z + depth * 0.05);
        const lick = fall > 0.22 && fall < 0.4 ? Math.sin((Math.PI * (fall - 0.22)) / 0.18) : 0;
        flare.visible = roast > 0.12 && lick > 0.02;
        flare.position.set(x, 0.12, z + 0.06);
        (flare.material as THREE.SpriteMaterial).opacity = lick * 0.75;
      });
    },
  };
}
