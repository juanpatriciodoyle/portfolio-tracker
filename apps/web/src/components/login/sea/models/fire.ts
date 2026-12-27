/**
 * Flames: a few flat tongues facing us, each drawn by its own small shader, licking and curling as the noise climbs
 * through them. Smoke and sparks rise from the same place in `fx`.
 */
import * as THREE from 'three';
import { NOISE } from '../sky';

export interface FireModel {
  root: THREE.Group;
  /** `burn` 0 is out, 1 is fed; `time` in seconds. */
  set(burn: number, time: number): void;
}

/** Each tongue: across, deep, how wide and how tall when burning. */
const TONGUES = [
  [0, -0.06, 0.36, 0.66],
  [-0.14, 0.02, 0.24, 0.46],
  [0.15, 0.03, 0.26, 0.5],
  [-0.05, 0.1, 0.22, 0.34],
  [0.07, 0.11, 0.2, 0.3],
] as const;

function tongue(seed: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    // Sunk with its shore like everything else there.
    clipping: true,
    uniforms: { uTime: { value: 0 }, uSeed: { value: seed }, uPower: { value: 1 } },
    vertexShader: `
      #include <clipping_planes_pars_vertex>
      varying vec2 vAt;
      void main() {
        vAt = uv;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <clipping_planes_vertex>
      }`,
    fragmentShader: `
      #include <clipping_planes_pars_fragment>
      uniform float uTime;
      uniform float uSeed;
      uniform float uPower;
      varying vec2 vAt;
      ${NOISE}
      void main() {
        #include <clipping_planes_fragment>
        float climb = uTime * 2.1 + uSeed * 7.0;
        float curl = noise(vec2(vAt.x * 3.0 + uSeed, vAt.y * 3.0 - climb)) - 0.5;
        float flick = noise(vec2(vAt.x * 7.0 - uSeed, vAt.y * 4.0 - climb * 1.7));
        float across = (vAt.x - 0.5) * 2.0 + curl * 1.5 * vAt.y;
        // Round at the foot, drawn out to a point, and torn at the top.
        float wide = sqrt(max(0.0, vAt.y * (1.0 - vAt.y))) * 1.6 * (1.0 - vAt.y * 0.6);
        float body = smoothstep(wide, wide * 0.55, abs(across)) * smoothstep(0.95, 0.55, vAt.y + (flick - 0.5) * 0.85);
        float core = smoothstep(wide * 0.55, 0.0, abs(across)) * smoothstep(0.5, 0.08, vAt.y);
        vec3 colour = mix(vec3(1.0, 0.2, 0.01), vec3(1.0, 0.46, 0.04), smoothstep(0.55, 0.15, vAt.y + (flick - 0.5) * 0.3));
        colour = mix(colour, vec3(1.0, 0.76, 0.3), core);
        gl_FragColor = vec4(colour, body * (0.56 + 0.2 * core) * uPower);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

export function makeFire(): FireModel {
  const root = new THREE.Group();
  // Its foot at the origin, so that it grows upwards from the embers.
  const sheet = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const flames = TONGUES.map(([x, z, wide, tall], i) => {
    const flame = new THREE.Mesh(sheet, tongue(i * 1.7 + 0.3));
    flame.position.set(x, 0.03, z);
    flame.renderOrder = 7;
    root.add(flame);
    return { flame, wide, tall };
  });
  return {
    root,
    set(burn, time) {
      flames.forEach(({ flame, wide, tall }, i) => {
        const breath = 1 + 0.12 * Math.sin(time * (5.3 + i) + i * 2) + 0.07 * Math.sin(time * (11 + i * 1.7));
        flame.visible = burn > 0.03;
        flame.scale.set(wide * (0.6 + 0.4 * burn), Math.max(0.001, tall * burn * breath), 1);
        const { uniforms } = flame.material;
        uniforms.uTime!.value = time % 600;
        uniforms.uPower!.value = Math.min(1, burn * 1.5);
      });
    },
  };
}
