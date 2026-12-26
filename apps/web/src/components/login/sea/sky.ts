/**
 * The night sky: stars, thin cloud, the mist on the horizon, the moon as it is tonight, a shooting star now and then, a
 * hurricane's low cloud and lightning and, at the end of a trip, the sunrise. Drawn behind everything, pixel by pixel.
 * Its colours are also what the water reflects.
 */
import * as THREE from 'three';

/** The colour of the sky `elev` radians above the horizon; below it, the deep. */
export const SKY_COLOR = `
  uniform float uDawn;
  vec3 skyColor(float elev) {
    float h = clamp(elev / 0.34, 0.0, 1.0);
    vec3 night = mix(vec3(0.098, 0.176, 0.286), vec3(0.028, 0.055, 0.125), pow(h, 0.55));
    night = mix(night, vec3(0.008, 0.016, 0.045), smoothstep(0.42, 1.0, h));
    vec3 dawn = mix(vec3(1.0, 0.63, 0.38), vec3(0.72, 0.48, 0.62), smoothstep(0.0, 0.3, h));
    dawn = mix(dawn, vec3(0.2, 0.3, 0.55), smoothstep(0.25, 1.0, h));
    return mix(night, dawn, uDawn);
  }
`;

export const NOISE = `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
`;

export interface SkyModel {
  mesh: THREE.Mesh;
  /** `horizon` and the moon are in device pixels from the bottom left. */
  set(values: {
    time: number;
    dawn: number;
    moon: { lit: number; side: number };
    /** A shooting star: how bright its streak, and how far along it has got. */
    streak: { alpha: number; along: number };
    /** How dark the storm, how bright the flash, and where the bolt comes down, in device pixels across. */
    storm: number;
    flash: number;
    bolt: number;
    horizon: number;
    focal: number;
    width: number;
    height: number;
    ratio: number;
    pan: number;
  }): { x: number; y: number };
}

export function makeSky(): SkyModel {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const uniforms = {
    uDawn: { value: 0 },
    uTime: { value: 0 },
    uHorizon: { value: 300 },
    uFocal: { value: 1000 },
    uSize: { value: new THREE.Vector2(1, 1) },
    uRatio: { value: 1 },
    uMoon: { value: new THREE.Vector2() },
    uLit: { value: 1 },
    uSide: { value: 1 },
    uStreak: { value: new THREE.Vector2() },
    uPan: { value: 0 },
    uStorm: { value: 0 },
    uFlash: { value: 0 },
    uBolt: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      uniform float uTime, uHorizon, uFocal, uRatio, uLit, uSide, uPan, uStorm, uFlash, uBolt;
      uniform vec2 uSize, uMoon, uStreak;
      ${SKY_COLOR}
      ${NOISE}
      float fbm(vec2 p) { return noise(p) * 0.55 + noise(p * 2.1) * 0.3 + noise(p * 4.3) * 0.15; }
      void main() {
        vec2 px = gl_FragCoord.xy;
        float elev = atan((px.y - uHorizon) / uFocal);
        vec3 col = skyColor(max(elev, 0.0));

        // Stars, a few of them twinkling.
        vec2 cell = floor((px + vec2(uPan * 0.04, 0.0)) / (44.0 * uRatio));
        vec2 at = (cell + 0.15 + 0.7 * vec2(hash(cell), hash(cell + 7.0))) * 44.0 * uRatio - vec2(uPan * 0.04, 0.0);
        float bright = step(0.42, hash(cell + 3.0)) * (0.25 + 0.75 * pow(hash(cell + 5.0), 3.0));
        float twinkle = 0.8 + 0.2 * sin(uTime * (1.0 + 2.0 * hash(cell + 9.0)) + hash(cell) * 30.0);
        float star = smoothstep(1.7 * uRatio, 0.2 * uRatio, length(px - at));
        col += vec3(0.75, 0.82, 0.95) * star * bright * twinkle * smoothstep(0.02, 0.12, elev) * (1.0 - uDawn);

        // The moon as it is tonight: the line between its day and night is half an ellipse across the disc. Its night
        // side keeps a faint light from the earth.
        float radius = 25.0 * uRatio;
        vec2 from = px - uMoon;
        float disc = smoothstep(radius + uRatio, radius - uRatio, length(from));
        float across = sqrt(max(radius * radius - from.y * from.y, 0.0));
        float day = smoothstep(-1.2 * uRatio, 1.2 * uRatio, from.x * uSide - (1.0 - 2.0 * uLit) * across);
        float face = 0.86 + 0.14 * noise(from / (6.0 * uRatio)) - 0.1 * noise(from / (13.0 * uRatio));
        float shine = disc * mix(0.07, 1.0, day);
        float fade = 1.0 - uDawn * 0.85;
        col = mix(col, vec3(0.93, 0.95, 0.98) * face, shine * fade);
        col += vec3(0.22, 0.3, 0.46) * exp(-max(length(from), radius) / (radius * 2.6)) * (0.12 + 0.88 * uLit) * fade * (1.0 - shine);

        // A shooting star, thin and quick, high on the left of the moon.
        if (uStreak.x > 0.001) {
          vec2 head = vec2(uSize.x * (0.74 - 0.3 * uStreak.y), uSize.y * (0.95 - 0.17 * uStreak.y));
          vec2 way = normalize(vec2(-0.3 * uSize.x, -0.17 * uSize.y));
          vec2 rel = px - head;
          float along = dot(rel, -way);
          float off = length(rel + way * along);
          float tail = smoothstep(uSize.x * 0.11, 0.0, along) * step(0.0, along);
          col += vec3(0.85, 0.92, 1.0) * uStreak.x * (tail * smoothstep(1.8 * uRatio, 0.2 * uRatio, off) + exp(-length(rel) / (3.0 * uRatio))) * (1.0 - uDawn);
        }

        // Thin cloud drifting, lit where it passes the moon.
        vec2 sky = vec2((px.x + uPan * 0.08) / uFocal * 2.2 + uTime * 0.008, elev * 13.0);
        float cloud = smoothstep(0.52, 0.86, fbm(sky)) * smoothstep(0.02, 0.07, elev) * smoothstep(0.34, 0.1, elev);
        float lit = exp(-length(from) / (radius * 7.0));
        col = mix(col, mix(skyColor(0.0) * 1.15, vec3(0.42, 0.5, 0.66), lit * (1.0 - uDawn)), cloud * 0.55);
        col = mix(col, vec3(1.0, 0.74, 0.6), cloud * uDawn * 0.45);

        // A hurricane: low heavy cloud hurrying over, and nothing of the stars or the moon through it.
        if (uStorm > 0.001) {
          vec2 low = vec2((px.x + uPan * 0.2) / uFocal * 1.6 + uTime * 0.09, elev * 7.0 - uTime * 0.02);
          float heavy = fbm(low) * 0.65 + fbm(low * 2.3 + vec2(uTime * 0.05, 1.0)) * 0.35;
          vec3 cloudy = mix(vec3(0.012, 0.02, 0.036), vec3(0.09, 0.115, 0.165), smoothstep(0.3, 0.75, heavy));
          col = mix(col, cloudy, uStorm * smoothstep(-0.01, 0.04, elev));
          // Lightning lights the cloud from within, and forks down to the sea.
          col += vec3(0.42, 0.48, 0.66) * uFlash * smoothstep(0.35, 0.8, heavy) * smoothstep(0.0, 0.05, elev);
          if (uFlash > 0.01 && elev > 0.0) {
            float h = px.y / uRatio;
            float x = uBolt + ((noise(vec2(h * 0.035, 3.0)) - 0.5) * 70.0 + (noise(vec2(h * 0.17, 9.0)) - 0.5) * 18.0) * uRatio;
            float d = abs(px.x - x);
            col += vec3(0.8, 0.86, 1.0) * uFlash * (smoothstep(2.2 * uRatio, 0.3 * uRatio, d) + 0.25 * exp(-d / (9.0 * uRatio)));
          }
        }

        // The sun comes up over home.
        vec2 sun = vec2(uSize.x * 0.2, uHorizon - radius * 1.6 + uDawn * radius * 4.6);
        float d = length(px - sun);
        col += vec3(1.0, 0.62, 0.32) * exp(-d / (radius * 4.0)) * uDawn * 0.6;
        col = mix(col, vec3(1.0, 0.9, 0.68), smoothstep(radius * 1.25 + uRatio, radius * 1.25 - uRatio, d) * uDawn * step(uHorizon, px.y));

        // Mist lying on the horizon.
        col += vec3(0.06, 0.1, 0.16) * exp(-abs(elev) * 46.0) * (1.0 - uDawn * 0.6);

        // Under the horizon there is only dark water.
        col = mix(col, mix(vec3(0.004, 0.018, 0.036), vec3(0.05, 0.08, 0.13), uDawn), smoothstep(0.0, -0.035, elev));
        col += (hash(px + fract(uTime)) - 0.5) / 255.0;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const quad = new THREE.Mesh(geometry, material);
  quad.frustumCulled = false;
  quad.renderOrder = -100;

  return {
    mesh: quad,
    set({ time, dawn, moon, streak, storm, flash, bolt, horizon, focal, width, height, ratio, pan }) {
      uniforms.uStorm.value = storm;
      uniforms.uFlash.value = flash;
      uniforms.uBolt.value = bolt;
      uniforms.uTime.value = time % 600;
      uniforms.uDawn.value = dawn;
      uniforms.uLit.value = moon.lit;
      uniforms.uSide.value = moon.side;
      uniforms.uStreak.value.set(streak.alpha, streak.along);
      uniforms.uHorizon.value = horizon;
      uniforms.uFocal.value = focal;
      uniforms.uSize.value.set(width, height);
      uniforms.uRatio.value = ratio;
      uniforms.uPan.value = pan;
      // High on the right, clear of the card in the middle.
      const at = { x: width * 0.93 - pan * 0.02, y: height - Math.max(70 * ratio, (height - horizon) * 0.24) };
      uniforms.uMoon.value.set(at.x, at.y);
      return at;
    },
  };
}
