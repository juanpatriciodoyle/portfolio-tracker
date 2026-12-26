/**
 * The sea, cut open like an aquarium: its surface running back to the horizon, the glass in front that shows the deep,
 * and the drift in the water. The swells, tides and ridges come from the same numbers the boat floats on; the small
 * ripples from a wind of many waves; and the deep stays dark until a light falls on it. It freezes, cracks and churns.
 */
import * as THREE from 'three';
import { islandHeight, homeHeight, restingAt, HOME_ROCKS, ISLAND_ROCKS } from '../../../lib/sea/ground';
import { LIGHT } from '../../../lib/sea/light';
import { BEAM } from '../../../lib/sea/step';
import { CRACK } from '../../../lib/sea/threats/crack';
import { BORE_WIDTH, CREST, LEAN, RIDGE, RIDGES, WAVES, waveNumber } from '../../../lib/sea/water';
import type { SeaPose } from '../../../lib/sea/weatherLook';
import { dice } from './models/materials';
import { NOISE, SKY_COLOR } from './sky';

/** How far in front of the plane of play the glass stands. */
export const GLASS_Z = 2.5;
export const LAMPS = 6;
/** Ripples spreading at once. */
export const RINGS = 12;
/** The ground covered by the map of foam along the shores, in metres. */
const SHORES = { x: -45, width: 215, z: -6, depth: 9 } as const;

/** Cracks in the ice drawn at once. */
const CRACKS = CRACK.count;

/** The swell, as the shader reads it. Kept beside the numbers it is built from. */
export const waveUniforms = () => ({
  uTime: { value: 0 },
  uTide: { value: 0 },
  uSwell: { value: 1 },
  uRidges: { value: Array.from({ length: RIDGES }, () => new THREE.Vector4(0, 0, -1, 0)) },
  uHeight: { value: new THREE.Vector3(...WAVES.map((wave) => wave.height)) },
  uNumber: { value: new THREE.Vector3(...WAVES.map((wave) => waveNumber(wave.length))) },
  uSpeed: { value: new THREE.Vector3(...WAVES.map((wave) => wave.speed)) },
  uStart: { value: new THREE.Vector3(...WAVES.map((wave) => wave.start)) },
  uLean: { value: LEAN },
  uCrest: { value: CREST },
  uBore: { value: new THREE.Vector3(0, 0, BORE_WIDTH) },
});

const SWELL = `
  uniform float uTime, uLean, uCrest, uTide, uSwell;
  uniform vec3 uHeight, uNumber, uSpeed, uStart, uBore;
  uniform vec4 uRidges[${RIDGES}];
  // A ridge rolls across the sea, but its ends die away far off.
  float ridgeAt(vec4 r, float x, float z) {
    if (r.y <= 0.001) return 0.0;
    float ahead = (x - r.x) * r.z;
    return r.y * exp(-pow(ahead / (ahead > 0.0 ? ${RIDGE.front.toFixed(3)} : ${RIDGE.back.toFixed(3)}), 2.0)) * smoothstep(-48.0, -10.0, z);
  }
  float swell(float x, float z) {
    vec3 phase = uNumber * (x + uLean * z + uSpeed * uTime) + uStart;
    float bore = uBore.y * exp(-pow((x - uBore.x) / uBore.z, 2.0));
    float h = dot(uHeight, sin(phase) - uCrest * cos(2.0 * phase)) * uSwell + bore;
    for (int i = 0; i < ${RIDGES}; i++) h += ridgeAt(uRidges[i], x, z);
    return h + uTide;
  }
  // How far a breaking crest leans over the way it rolls.
  float lip(float x) {
    float over = 0.0;
    for (int i = 0; i < ${RIDGES}; i++) {
      vec4 r = uRidges[i];
      over += r.z * r.w * r.y * 0.24 * exp(-pow((x - r.x - r.z * 0.25) / 0.42, 2.0));
    }
    return over;
  }
`;

/** Where the lights reach into the water, at a point of the plane of play. */
const REVEAL = `
  uniform vec4 uBeam;
  uniform vec2 uSweep;
  uniform vec3 uStar, uDiver;
  vec3 reveal(vec2 p) {
    vec2 d = p - uBeam.xy;
    float far = length(d);
    float angle = acos(clamp(dot(d / max(far, 0.001), vec2(cos(uBeam.z), sin(uBeam.z))), -1.0, 1.0));
    float beam = uBeam.w * smoothstep(${(LIGHT.spread * 1.45).toFixed(3)}, ${(LIGHT.spread * 0.7).toFixed(3)}, angle) * smoothstep(${(LIGHT.range + 1).toFixed(1)}, ${(LIGHT.range * 0.7).toFixed(1)}, far);
    float sweep = uSweep.y * smoothstep(${(BEAM.width * 1.5).toFixed(2)}, ${(BEAM.width * 0.45).toFixed(2)}, abs(p.x - uSweep.x));
    float star = uStar.z * smoothstep(9.0, 3.0, length(p - uStar.xy)) + uDiver.z * smoothstep(2.6, 0.6, length(p - uDiver.xy)) * 0.75;
    return vec3(beam, sweep, star);
  }
`;

export interface Lamp {
  at: THREE.Vector3;
  color: THREE.Color;
  power: number;
}

export interface WaterValues {
  time: number;
  dawn: number;
  cameraX: number;
  lamps: Lamp[];
  moonDirection: THREE.Vector3;
  /** How much of the moon is lit: the darker it is, the darker the water. */
  moonLit: number;
  lantern: THREE.Vector3;
  glow: number;
  ratio: number;
  boat: { x: number; yaw: number; speed: number; air: number };
  beam: { aim: number; power: number };
  sweep: { x: number; power: number };
  star: { x: number; y: number; power: number };
  /** How far each shore has gone into the distance: its foam goes with it. */
  shores: { home: number; island: number };
  reflection: THREE.Texture | null;
  /** The size of the picture, in device pixels. */
  viewport: THREE.Vector2;
  sea: SeaPose;
  cracks: readonly { x: number; open: number; alpha: number; lit: number }[];
  /** The orca's shadow under the ice. */
  shadow: { x: number; alpha: number; lit: number };
  /** Where a waterspout touches the sea, and how far it has lifted. */
  spout: { x: number; lift: number; alpha: number; lit: number };
  rain: number;
  /** Where he is under the water, which the water keeps clear of. */
  diver: { x: number; y: number; power: number };
}

export interface WaterModel {
  root: THREE.Group;
  set(values: WaterValues): void;
  /** A ring spreading from something that broke the surface; `strength` above 0.5 leaves foam. */
  ripple(x: number, z: number, time: number, strength: number): void;
}

/**
 * A tile of wind ripples: the slopes of many small waves running mostly one way, their lengths a whole number of times
 * into the tile so that it repeats without a seam. Red and green hold the slopes, blue the height.
 */
function ripples(): THREE.DataTexture {
  const size = 256;
  const random = dice(41);
  const waves = Array.from({ length: 64 }, () => {
    // Longer waves keep to the wind; short chop runs every way.
    const length = 3 + Math.floor(random() ** 1.6 * 30);
    const spread = (random() - 0.5) * (1.1 + length / 14);
    const angle = Math.PI + spread;
    const [i, j] = [Math.round(Math.cos(angle) * length), Math.round(Math.sin(angle) * length)];
    return { i, j, height: (1 / Math.max(3, Math.hypot(i, j)) ** 1.7) * (0.5 + random()), phase: Math.floor(random() * size) };
  });
  const slopes = new Float32Array(size * size * 3);
  // One turn of sine, looked up: the waves all land on whole steps of it.
  const turn = Float32Array.from({ length: size }, (_, i) => Math.sin((2 * Math.PI * i) / size));
  let most = 0.0001;
  let tallest = 0.0001;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let [dx, dy, h] = [0, 0, 0];
      for (const wave of waves) {
        const at = (((wave.i * x + wave.j * y + wave.phase) % size) + size) % size;
        const s = turn[at]! * wave.height;
        h += turn[(at + size / 4) % size]! * wave.height;
        dx -= s * wave.i;
        dy -= s * wave.j;
      }
      slopes.set([dx, dy, h], (y * size + x) * 3);
      most = Math.max(most, Math.abs(dx), Math.abs(dy));
      tallest = Math.max(tallest, Math.abs(h));
    }
  }
  const data = new Uint8Array(size * size * 4);
  for (let k = 0; k < size * size; k += 1) {
    data[k * 4] = 128 + (slopes[k * 3]! / most) * 127;
    data[k * 4 + 1] = 128 + (slopes[k * 3 + 1]! / most) * 127;
    data[k * 4 + 2] = 128 + (slopes[k * 3 + 2]! / tallest) * 127;
    data[k * 4 + 3] = 255;
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/** Where foam lies: a band of water round every shore and every rock that breaks the surface. */
function foamMap(): THREE.DataTexture {
  const [wide, deep, step] = [1720, 72, 0.125];
  const rocks = [
    ...HOME_ROCKS.map((rock) => ({ ...rock, y: restingAt(rock, homeHeight) })),
    ...ISLAND_ROCKS.map((rock) => ({ ...rock, y: restingAt(rock, islandHeight) })),
  ];
  const land = new Uint8Array(wide * deep);
  for (let j = 0; j < deep; j += 1) {
    const z = SHORES.z + j * step;
    for (let i = 0; i < wide; i += 1) {
      const x = SHORES.x + i * step;
      let top = x < 50 ? homeHeight(x, z) : islandHeight(x, z);
      for (const rock of rocks) {
        const off = Math.hypot(x - rock.x, z - rock.z) / (rock.radius * 0.9);
        if (off < 1) top = Math.max(top, rock.y + rock.radius * 0.66 * Math.sqrt(1 - off * off));
      }
      if (top > 0) land[j * wide + i] = 1;
    }
  }
  // How far each place is from land, swept across the map once each way.
  const reach = 5;
  const far = new Float32Array(wide * deep);
  for (let k = 0; k < far.length; k += 1) far[k] = land[k] ? 0 : reach + 1;
  const look = (i: number, j: number, di: number, dj: number) => {
    const [a, b] = [i + di, j + dj];
    if (a >= 0 && a < wide && b >= 0 && b < deep) far[j * wide + i] = Math.min(far[j * wide + i]!, far[b * wide + a]! + Math.hypot(di, dj));
  };
  for (let j = 0; j < deep; j += 1) {
    for (let i = 0; i < wide; i += 1) for (const [di, dj] of [[-1, 0], [0, -1], [-1, -1], [1, -1]] as const) look(i, j, di, dj);
  }
  for (let j = deep - 1; j >= 0; j -= 1) {
    for (let i = wide - 1; i >= 0; i -= 1) for (const [di, dj] of [[1, 0], [0, 1], [1, 1], [-1, 1]] as const) look(i, j, di, dj);
  }
  const data = new Uint8Array(wide * deep * 4);
  for (let k = 0; k < far.length; k += 1) {
    data[k * 4] = Math.max(0, 1 - far[k]! / reach) * 255;
    data[k * 4 + 3] = 255;
  }
  const texture = new THREE.DataTexture(data, wide, deep, THREE.RGBAFormat);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** A strip of sea, fine near the glass and coarse towards the horizon. */
function surfaceGeometry(): THREE.BufferGeometry {
  const columns = 440;
  const rows = 96;
  const points: number[] = [];
  const faces: number[] = [];
  for (let j = 0; j <= rows; j += 1) {
    const part = j / rows;
    const z = GLASS_Z - part ** 2.6 * 420;
    // Wider the further back, so the edges never show.
    const half = 70 + part ** 2 * 330;
    for (let i = 0; i <= columns; i += 1) points.push(-half + (2 * half * i) / columns, 0, z);
  }
  for (let j = 0; j < rows; j += 1) {
    for (let i = 0; i < columns; i += 1) {
      const a = j * (columns + 1) + i;
      const b = a + columns + 1;
      faces.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setIndex(faces);
  return geometry;
}

/** Painted once, however often the scene is put up: they never change. */
let tiles: { ripple: THREE.DataTexture; shore: THREE.DataTexture } | null = null;

export function makeWater(): WaterModel {
  tiles ??= { ripple: ripples(), shore: foamMap() };
  const root = new THREE.Group();
  const shared = {
    ...waveUniforms(),
    uDawn: { value: 0 },
    uMoonDirection: { value: new THREE.Vector3(0.4, 0.3, -0.8) },
    uMoonLit: { value: 1 },
    uLampAt: { value: Array.from({ length: LAMPS }, () => new THREE.Vector3()) },
    uLampColor: { value: Array.from({ length: LAMPS }, () => new THREE.Vector3()) },
    uLantern: { value: new THREE.Vector3() },
    uGlow: { value: 1 },
    uBeam: { value: new THREE.Vector4() },
    uSweep: { value: new THREE.Vector2() },
    uStar: { value: new THREE.Vector3() },
    uDiver: { value: new THREE.Vector3() },
    uIce: { value: 0 },
    uRain: { value: 0 },
    uCracks: { value: Array.from({ length: CRACKS }, () => new THREE.Vector4()) },
    uShadow: { value: new THREE.Vector3() },
    uSpout: { value: new THREE.Vector4() },
    uBoat: { value: new THREE.Vector4(0, 1, 0, 0) },
    uAir: { value: 0 },
    uRipple: { value: tiles.ripple },
    uShore: { value: tiles.shore },
    uShoreAway: { value: new THREE.Vector2() },
    uRings: { value: Array.from({ length: RINGS }, () => new THREE.Vector4(0, 0, -100, 0)) },
    uReflection: { value: null as THREE.Texture | null },
    uReflect: { value: 0 },
    uViewport: { value: new THREE.Vector2(1, 1) },
  };

  const surface = new THREE.ShaderMaterial({
    uniforms: shared,
    vertexShader: `
      ${SWELL}
      varying vec3 vWorld;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        float calm = smoothstep(-190.0, -45.0, world.z);
        float z = min(world.z, 0.0);
        world.y = mix(uTide, swell(world.x, z), calm);
        world.x += lip(world.x) * smoothstep(-30.0, -6.0, z);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      ${SWELL}
      ${SKY_COLOR}
      ${NOISE}
      uniform vec3 uMoonDirection, uLampAt[${LAMPS}], uLampColor[${LAMPS}];
      uniform float uMoonLit, uAir, uReflect, uIce, uRain;
      uniform vec4 uBoat, uRings[${RINGS}], uCracks[${CRACKS}], uSpout;
      uniform vec3 uShadow;
      uniform vec2 uShoreAway, uViewport;
      uniform sampler2D uRipple, uShore, uReflection;
      varying vec3 vWorld;
      // The scene's own tone curve, for the reflection, which is drawn without it.
      vec3 toned(vec3 c) {
        c *= 1.2 / 0.6;
        c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081);
        return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
      }
      void main() {
        float x = vWorld.x, z = min(vWorld.z, 0.0);
        vec3 phase = uNumber * (x + uLean * z + uSpeed * uTime) + uStart;
        vec3 slope = uHeight * uNumber * (cos(phase) + 2.0 * uCrest * sin(2.0 * phase)) * uSwell;
        float dx = slope.x + slope.y + slope.z;
        float dz = dx * uLean;
        // The walls of water: their slopes, their white lips and the light through their thin tops.
        float crest = 0.0;
        for (int i = 0; i < ${RIDGES}; i++) {
          vec4 r = uRidges[i];
          if (r.y <= 0.001) continue;
          float ahead = (x - r.x) * r.z;
          float wide = ahead > 0.0 ? ${RIDGE.front.toFixed(3)} : ${RIDGE.back.toFixed(3)};
          float fade = smoothstep(-48.0, -10.0, z);
          dx += ridgeAt(r, x, z) * (-2.0 * ahead / (wide * wide)) * r.z;
          crest += exp(-pow((ahead - 0.1) / 0.42, 2.0)) * r.w * smoothstep(0.25, 0.8, r.y) * fade;
        }
        vec2 p = vWorld.xz;
        float dist = length(p - cameraPosition.xz);
        // Ripples of a wind blowing towards home, at three sizes, each drifting at its own pace.
        mat2 turnB = mat2(0.8, 0.6, -0.6, 0.8), turnC = mat2(0.6, -0.8, 0.8, 0.6);
        vec3 a = texture2D(uRipple, p / 11.0 + uTime * vec2(0.024, 0.004)).rgb;
        vec3 b = texture2D(uRipple, turnB * p / 4.3 + uTime * vec2(0.05, -0.017)).rgb;
        vec3 c = texture2D(uRipple, turnC * p / 1.6 + uTime * vec2(-0.031, 0.092)).rgb;
        vec2 wind = (a.rg - 0.5) * 0.5 + transpose(turnB) * (b.rg - 0.5) * 0.36 + transpose(turnC) * (c.rg - 0.5) * 0.3 * smoothstep(90.0, 25.0, dist);
        // Under ice nothing ripples; in a storm everything does.
        wind *= (1.0 - uIce * 0.93) * (1.0 + uRain * 0.6);
        // Far off, broad patches of wind break the swell's straight lines.
        vec3 broad = texture2D(uRipple, turnB * p / 47.0 + uTime * vec2(0.006, 0.0025)).rgb;
        wind += (broad.rg - 0.5) * 0.42 * smoothstep(12.0, 60.0, dist);
        dx *= 1.0 - 0.55 * smoothstep(30.0, 110.0, dist);
        dz *= 1.0 - 0.55 * smoothstep(30.0, 110.0, dist);
        float calmer = mix(1.0, 1.0 / max(uSwell, 1.0), smoothstep(8.0, 34.0, dist));
        dx *= calmer;
        dz *= calmer;
        dx += wind.x;
        dz += wind.y;
        float grain = c.b * 0.6 + b.b * 0.4;
        float foam = 0.0;
        // Rain: little rings all over.
        if (uRain > 0.01 && dist < 60.0) {
          vec2 cell = floor(p * 2.4);
          float t = fract(uTime * 1.7 + hash(cell));
          vec2 from = fract(p * 2.4) - 0.3 - 0.4 * vec2(hash(cell + 3.0), hash(cell + 9.0));
          float d = length(from);
          float ring = exp(-pow((d - t * 0.45) * 16.0, 2.0)) * (1.0 - t) * uRain;
          vec2 out_ = from / max(d, 0.001);
          dx += out_.x * ring * 0.9;
          dz += out_.y * ring * 0.9;
        }
        // Rings from whatever broke the surface.
        for (int i = 0; i < ${RINGS}; i++) {
          float age = uTime - uRings[i].z;
          if (age < 0.0 || age > 2.4) continue;
          vec2 from = p - uRings[i].xy;
          float d = length(from);
          float ring = 0.25 + age * 1.5;
          float band = exp(-pow((d - ring) * 3.2, 2.0)) * uRings[i].w * (1.0 - age / 2.4);
          vec2 out_ = from / max(d, 0.001);
          float wave = cos((d - ring) * 13.0) * band * 0.7;
          dx += out_.x * wave;
          dz += out_.y * wave;
          foam += band * smoothstep(0.45, 1.0, uRings[i].w) * smoothstep(0.35, 0.6, grain);
        }
        // Foam: on the crests, along the hull and round every shore.
        foam += smoothstep(0.17, 0.27, vWorld.y - uTide) * smoothstep(0.5, 0.68, grain) * 0.8 * (1.0 - uIce);
        foam += crest * smoothstep(0.3, 0.62, grain + crest * 0.25) * 1.1;
        // Churned white where the spout touches.
        if (uSpout.z > 0.01) {
          float d = length(vec2(x - uSpout.x, p.y * 1.3));
          float down = (1.0 - uSpout.y) * uSpout.z;
          foam += down * (exp(-pow((d - 0.9 - 0.2 * sin(uTime * 5.0)) * 2.0, 2.0)) + smoothstep(1.3, 0.2, d) * smoothstep(0.3, 0.6, grain));
        }
        vec2 rel = p - vec2(uBoat.x, 0.0);
        vec2 hull = vec2(rel.x * uBoat.y - rel.y * uBoat.z, rel.x * uBoat.z + rel.y * uBoat.y);
        float around = length(hull / vec2(2.3, 0.92));
        foam += smoothstep(1.42, 1.08, around) * smoothstep(0.82, 1.0, around) * (0.2 + min(uBoat.w, 3.5) * 0.2) * smoothstep(0.42, 0.62, grain) * (1.0 - smoothstep(0.02, 0.45, uAir));
        vec2 shore = (p - vec2(${SHORES.x.toFixed(1)}, ${SHORES.z.toFixed(1)})) / vec2(${SHORES.width.toFixed(1)}, ${SHORES.depth.toFixed(1)});
        if (shore.x > 0.0 && shore.x < 1.0 && shore.y > 0.0 && shore.y < 1.0) {
          float away = x < 50.0 ? uShoreAway.x : uShoreAway.y;
          float near = texture2D(uShore, shore).r;
          float surge = 0.55 + 0.45 * sin(uTime * 1.5 + x * 2.1 + grain * 4.0);
          foam += smoothstep(0.1, 1.0, near * (0.6 + 0.6 * surge)) * smoothstep(0.34, 0.6, grain) * away * (1.0 - smoothstep(0.15, 0.5, abs(uTide))) * (1.0 - uIce);
        }
        foam = clamp(foam, 0.0, 1.0);

        vec3 normal = normalize(vec3(-dx, 1.0, -dz));
        vec3 view = normalize(cameraPosition - vWorld);
        float fresnel = 0.02 + 0.98 * pow(1.0 - max(dot(normal, view), 0.0), 5.0);
        vec3 mirrored = reflect(-view, normal);
        vec3 sky = skyColor(max(asin(clamp(mirrored.y, -1.0, 1.0)), 0.0)) * (0.75 + 0.25 * uMoonLit);
        vec3 deep = mix(vec3(0.006, 0.032, 0.055), vec3(0.11, 0.14, 0.2), uDawn);
        vec3 col = mix(deep, sky, clamp(fresnel * 0.95 + 0.14, 0.0, 1.0));
        // The house, the boat and the tower mirrored, broken up by the ripples.
        if (uReflect > 0.0) {
          vec2 at = gl_FragCoord.xy / uViewport + vec2(dx, dz) * vec2(0.022, 0.055);
          vec4 seen = texture2D(uReflection, at);
          col = mix(col, toned(seen.rgb), seen.a * clamp(fresnel * 1.6 + 0.42, 0.0, 0.85) * smoothstep(70.0, 25.0, dist));
        }
        // The moon's road across the water, fainter as it wanes.
        col += vec3(0.7, 0.8, 1.0) * pow(max(dot(mirrored, uMoonDirection), 0.0), 140.0) * (0.15 + 0.85 * uMoonLit) * (1.0 - uDawn) * (1.0 - uRain);
        col += vec3(0.16, 0.42, 0.46) * crest * 0.75;
        col += vec3(1.0, 0.72, 0.45) * pow(max(dot(mirrored, uMoonDirection), 0.0), 30.0) * uDawn * 0.6;
        // Every lamp leaves its streak.
        vec3 lamplight = vec3(0.0);
        for (int i = 0; i < ${LAMPS}; i++) {
          vec3 to = uLampAt[i] - vWorld;
          float d = length(to);
          to /= d;
          float fall = 1.0 / (1.0 + 0.045 * d * d);
          float spark = pow(max(dot(normal, normalize(to + view)), 0.0), 60.0) * 2.6 + max(dot(normal, to), 0.0) * 0.12;
          col += uLampColor[i] * spark * fall;
          lamplight += uLampColor[i] * fall;
        }
        vec3 froth = mix(vec3(0.3, 0.4, 0.52) * (0.55 + 0.45 * uMoonLit), vec3(0.95, 0.82, 0.74), uDawn) + lamplight * 0.6;
        col = mix(col, froth, clamp(foam, 0.0, 1.0) * 0.75 * smoothstep(120.0, 40.0, dist));
        // Frozen over: a pale sheet with snow blown across it, the orca's shadow under it and the cracks.
        if (uIce > 0.001) {
          float drift = noise(p * vec2(0.3, 0.38)) * 0.65 + noise(p * vec2(1.1, 1.4) + 7.0) * 0.35;
          vec3 ice = mix(vec3(0.07, 0.13, 0.23), vec3(0.27, 0.37, 0.52), smoothstep(0.42, 0.78, drift)) * (0.65 + 0.35 * uMoonLit);
          ice += sky * fresnel * 0.35 + lamplight * 0.55;
          ice += vec3(0.6, 0.72, 0.9) * pow(hash(floor(p * 14.0)), 90.0) * 0.55 * smoothstep(40.0, 12.0, dist);
          float under = exp(-pow((x - uShadow.x) / 1.7, 2.0) - pow((p.y + 0.3) / 0.75, 2.0)) * uShadow.y;
          ice *= 1.0 - 0.6 * under;
          ice += vec3(0.05, 0.3, 0.6) * under * uShadow.z * 0.6;
          for (int i = 0; i < ${CRACKS}; i++) {
            vec4 k = uCracks[i];
            // Only near it is its jagged line worth working out.
            if (k.z < 0.001 || abs(x - k.x) > 2.4) continue;
            float jag = (noise(vec2(p.y * 2.3, k.x)) - 0.5) * 0.45 + (noise(vec2(p.y * 7.0, k.x + 3.0)) - 0.5) * 0.12;
            float d = abs(x - k.x - jag - p.y * 0.1);
            float run = k.z * smoothstep(-11.0, -2.0, p.y);
            float open = smoothstep(0.45 * k.y, 0.45 * k.y - 0.07, d) * step(0.02, k.y) * run;
            float hair = smoothstep(0.07, 0.0, d) * run * 0.7;
            ice = mix(ice, vec3(0.01, 0.04, 0.07), max(open, hair));
            float glow = k.w;
            ice += vec3(0.08, 0.42, 0.95) * exp(-d * d * 2.4) * glow * run * 0.7;
          }
          col = mix(col, ice, uIce * (1.0 - smoothstep(60.0, 260.0, dist)));
        }
        col *= 1.0 - 0.3 * uRain;
        col = mix(col, skyColor(0.0) * 1.08, smoothstep(45.0, 330.0, dist));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const top = new THREE.Mesh(surfaceGeometry(), surface);
  top.frustumCulled = false;
  top.renderOrder = -10;

  const front = new THREE.ShaderMaterial({
    uniforms: shared,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      ${SWELL}
      varying vec3 vWorld;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        world.y = position.y > 0.0 ? swell(world.x, 0.0) : -40.0;
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      ${SWELL}
      ${NOISE}
      ${REVEAL}
      uniform float uDawn, uGlow, uMoonLit, uIce;
      uniform vec4 uCracks[${CRACKS}];
      uniform vec3 uLantern;
      varying vec3 vWorld;
      void main() {
        float top = swell(vWorld.x, 0.0);
        float depth = top - vWorld.y;
        vec3 shallow = mix(vec3(0.02, 0.135, 0.19), vec3(0.2, 0.29, 0.37), uDawn) * (0.7 + 0.3 * uMoonLit);
        vec3 deep = mix(vec3(0.004, 0.022, 0.046), vec3(0.03, 0.07, 0.13), uDawn);
        vec3 col = mix(shallow, deep, smoothstep(0.0, 4.5, depth));
        // The deep hides what is in it; the moon helps a little.
        float alpha = mix(0.18, 0.9, smoothstep(0.0, 4.2, depth)) + (1.0 - uMoonLit) * 0.05 * smoothstep(0.2, 1.5, depth);
        alpha = mix(alpha, alpha * 0.55, uDawn);
        // Shafts of moonlight leaning into the water.
        float lean = vWorld.x * 0.62 - vWorld.y * 0.24;
        float shaft = noise(vec2(lean + uTime * 0.11, uTime * 0.05)) * noise(vec2(lean * 2.7 - uTime * 0.17, 3.0));
        shaft = smoothstep(0.22, 0.7, shaft) * exp(-depth * 0.34) * smoothstep(0.05, 0.5, depth);
        col += mix(vec3(0.16, 0.34, 0.5), vec3(0.6, 0.45, 0.35), uDawn) * shaft * 0.55 * (0.35 + 0.65 * uMoonLit);
        // The lantern's warmth in the water under the boat.
        float near = exp(-length(vec2((vWorld.x - uLantern.x) * 0.55, vWorld.y - uLantern.y * 0.2)) * 0.62) * uGlow;
        col += vec3(0.5, 0.27, 0.07) * near * 0.42;
        // Where a light falls, the water clears.
        vec3 through = cameraPosition + (vWorld - cameraPosition) * (cameraPosition.z / (cameraPosition.z - vWorld.z));
        vec3 lit = reveal(through.xy) * smoothstep(0.02, 0.45, depth);
        float open = clamp(lit.x + lit.y + lit.z, 0.0, 1.0);
        alpha = mix(alpha, 0.07, open);
        col = mix(col, vec3(0.19, 0.26, 0.24) * lit.x + vec3(0.24, 0.24, 0.2) * lit.y + vec3(0.26, 0.32, 0.4) * lit.z, open * 0.7);
        alpha += 0.05 * open;
        // The bright line where the water meets the glass.
        float edge = 1.0 - smoothstep(0.0, 0.055, depth);
        float under = (1.0 - smoothstep(0.05, 0.4, depth)) * (0.6 + 0.4 * noise(vec2(vWorld.x * 2.4 - uTime, uTime * 0.6)));
        col = mix(col, vec3(0.2, 0.42, 0.55), under * 0.25);
        col = mix(col, mix(vec3(0.5, 0.68, 0.84), vec3(1.0, 0.82, 0.68), uDawn), edge * 0.7);
        col += vec3(1.0, 0.66, 0.32) * edge * near * 0.8;
        float solid = max(alpha, edge * 0.7);
        // A slab of ice along the top, broken where the cracks are.
        if (uIce > 0.001) {
          float thick = 0.24 + 0.08 * noise(vec2(vWorld.x * 3.0, 7.0));
          float slab = (1.0 - smoothstep(thick - 0.03, thick, depth)) * uIce;
          float glow = 0.0;
          for (int i = 0; i < ${CRACKS}; i++) {
            vec4 k = uCracks[i];
            float d = abs(vWorld.x - k.x - (noise(vec2(depth * 9.0, k.x)) - 0.5) * 0.12);
            slab *= 1.0 - smoothstep(0.45 * k.y, 0.45 * k.y - 0.07, d) * step(0.02, k.y) * k.z;
            glow += exp(-d * d * 2.4) * k.w * k.z;
          }
          vec3 ice = mix(vec3(0.62, 0.76, 0.9), vec3(0.14, 0.3, 0.46), smoothstep(0.02, thick, depth)) * (0.7 + 0.3 * uMoonLit);
          ice += vec3(0.08, 0.42, 0.95) * glow * 0.6 + vec3(0.6, 0.35, 0.1) * near;
          col = mix(col, ice, slab);
          solid = max(solid, slab * 0.92);
        }
        gl_FragColor = vec4(col, solid);
      }`,
  });
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(170, 2, 680, 1), front);
  glass.position.z = GLASS_Z;
  glass.frustumCulled = false;
  glass.renderOrder = 5;

  // Motes adrift in the deep, which the lights pick out.
  const count = 620;
  const seeds = new Float32Array(count * 3);
  for (let i = 0; i < count * 3; i += 1) seeds[i] = Math.abs(Math.sin(i * 91.7) * 43758.5453) % 1;
  const motes = new THREE.BufferGeometry();
  motes.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
  const drift = new THREE.ShaderMaterial({
    uniforms: { uTime: shared.uTime, uCamera: { value: 0 }, uRatio: { value: 1 }, uLantern: shared.uLantern, uGlow: shared.uGlow, uBeam: shared.uBeam, uSweep: shared.uSweep, uStar: shared.uStar, uDiver: shared.uDiver },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float uTime, uCamera, uRatio, uGlow; uniform vec3 uLantern;
      ${REVEAL}
      varying float vAlpha; varying float vWarm;
      void main() {
        float x = mod(position.x * 60.0 + uTime * 0.12 - uCamera, 60.0) - 30.0 + uCamera;
        float y = -0.5 - mod(position.y * 6.0 - uTime * (0.04 + position.z * 0.07), 6.0);
        float z = -3.0 + position.z * 5.0;
        x += sin(uTime * 0.4 + position.y * 20.0) * 0.2;
        vec3 lit = reveal(vec2(x, y));
        vAlpha = 0.07 + 0.22 * position.z * smoothstep(-0.6, -2.0, y) + clamp(lit.x + lit.y + lit.z, 0.0, 1.0) * 0.5;
        vWarm = max(exp(-length(vec2(x - uLantern.x, y)) * 0.4) * uGlow, lit.x * 0.6);
        gl_Position = projectionMatrix * viewMatrix * vec4(x, y, z, 1.0);
        gl_PointSize = (1.1 + position.z * 2.2) * uRatio;
      }`,
    fragmentShader: `
      varying float vAlpha; varying float vWarm;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        vec3 col = mix(vec3(0.5, 0.68, 0.85), vec3(1.0, 0.82, 0.55), clamp(vWarm * 2.0, 0.0, 1.0));
        gl_FragColor = vec4(col, smoothstep(0.5, 0.15, d) * (vAlpha + vWarm * 0.4));
      }`,
  });
  const snow = new THREE.Points(motes, drift);
  snow.frustumCulled = false;
  snow.renderOrder = 6;

  root.add(top, glass, snow);
  let slot = 0;

  return {
    root,
    set(values) {
      const { lamps, boat } = values;
      shared.uTime.value = values.time;
      shared.uDawn.value = values.dawn;
      shared.uMoonLit.value = values.moonLit;
      shared.uBore.value.set(values.sea.bore.x, values.sea.bore.height, BORE_WIDTH);
      shared.uMoonDirection.value.copy(values.moonDirection);
      shared.uLantern.value.copy(values.lantern);
      shared.uGlow.value = values.glow;
      shared.uBeam.value.set(values.lantern.x, values.lantern.y, values.beam.aim, values.beam.power);
      shared.uSweep.value.set(values.sweep.x, values.sweep.power);
      shared.uStar.value.set(values.star.x, values.star.y, values.star.power);
      shared.uDiver.value.set(values.diver.x, values.diver.y, values.diver.power);
      const { sea } = values;
      shared.uTide.value = sea.tide;
      shared.uSwell.value = sea.swell;
      shared.uIce.value = sea.ice;
      sea.ridges.forEach((ridge, i) => shared.uRidges.value[i]!.set(ridge.x, ridge.height, ridge.face, ridge.foam));
      shared.uRain.value = values.rain;
      values.cracks.forEach((crack, i) => shared.uCracks.value[i]!.set(crack.x, crack.open, crack.alpha, crack.lit));
      shared.uShadow.value.set(values.shadow.x, values.shadow.alpha, values.shadow.lit);
      shared.uSpout.value.set(values.spout.x, values.spout.lift, values.spout.alpha, values.spout.lit);
      shared.uBoat.value.set(boat.x, Math.cos(boat.yaw), Math.sin(boat.yaw), boat.speed);
      shared.uAir.value = boat.air;
      shared.uShoreAway.value.set(values.shores.home, values.shores.island);
      shared.uReflection.value = values.reflection;
      shared.uReflect.value = values.reflection ? 1 : 0;
      shared.uViewport.value.copy(values.viewport);
      for (let i = 0; i < LAMPS; i += 1) {
        const lamp = lamps[i];
        if (!lamp) continue;
        shared.uLampAt.value[i]!.copy(lamp.at);
        shared.uLampColor.value[i]!.set(lamp.color.r, lamp.color.g, lamp.color.b).multiplyScalar(lamp.power);
      }
      // The strips follow the camera in whole columns, so the ripples do not swim.
      top.position.x = Math.round(values.cameraX);
      glass.position.x = Math.round(values.cameraX);
      drift.uniforms.uCamera!.value = values.cameraX;
      drift.uniforms.uRatio!.value = values.ratio;
    },
    ripple(x, z, time, strength) {
      shared.uRings.value[slot]!.set(x, z, time, strength);
      slot = (slot + 1) % RINGS;
    },
  };
}
