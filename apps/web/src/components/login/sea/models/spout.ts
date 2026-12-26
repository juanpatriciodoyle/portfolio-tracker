/**
 * A waterspout: a twisting pipe of water and spray from the cloud down to the sea, wavering as it walks, its foot
 * lifting off the water for a moment at a time.
 */
import * as THREE from 'three';
import type { Pose } from '../../../../lib/sea/pose';
import { NOISE } from '../sky';
import { glowSprite } from './materials';

export interface SpoutModel {
  root: THREE.Group;
  set(pose: Pose): void;
}

export function makeSpout(halo: THREE.Texture): SpoutModel {
  const root = new THREE.Group();
  const shared = { uSpin: { value: 0 }, uAlpha: { value: 0 }, uBase: { value: 0 }, uLit: { value: 0 } };
  /** One sheet of it: how wide at foot and crown, and how thick. */
  const sheet = (foot: number, crown: number, density: number) => {
    const material = new THREE.ShaderMaterial({
      uniforms: { ...shared, uFoot: { value: foot }, uCrown: { value: crown }, uDensity: { value: density } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: `
        uniform float uSpin, uBase, uFoot, uCrown;
        varying vec2 vAt;
        varying float vFacing;
        void main() {
          float h = position.y + 0.5;
          float angle = atan(position.z, position.x);
          float wide = mix(uFoot, uCrown, pow(h, 2.4)) * (1.0 + 0.12 * sin(h * 21.0 - uSpin * 1.6 + angle * 2.0));
          float sway = sin(h * 3.4 + uSpin * 0.23) * 0.55 * h + sin(h * 9.0 - uSpin * 0.5) * 0.08;
          vec3 at = vec3(cos(angle) * wide + sway, uBase + h * (13.0 - uBase), sin(angle) * wide * 0.7);
          vec4 view = modelViewMatrix * vec4(at, 1.0);
          vAt = vec2(angle / 6.2831853, h);
          vFacing = abs(normalize(normalMatrix * vec3(cos(angle), 0.0, sin(angle))).z);
          gl_Position = projectionMatrix * view;
        }`,
      fragmentShader: `
        uniform float uSpin, uAlpha, uDensity, uLit;
        varying vec2 vAt;
        varying float vFacing;
        ${NOISE}
        void main() {
          // Bands of spray winding up it.
          float wind = vAt.x * 9.0 + vAt.y * 13.0 - uSpin * 1.4;
          float streak = noise(vec2(wind, vAt.y * 6.0 - uSpin * 0.6)) * 0.65 + noise(vec2(wind * 2.7, vAt.y * 17.0)) * 0.35;
          float edge = 1.0 - vFacing * 0.55;
          float a = uAlpha * uDensity * smoothstep(0.25, 0.75, streak) * edge * smoothstep(1.0, 0.82, vAt.y) * smoothstep(0.0, 0.03, vAt.y);
          vec3 col = mix(vec3(0.3, 0.38, 0.52), vec3(0.72, 0.82, 0.96), streak) * (1.0 + uLit * 0.45);
          gl_FragColor = vec4(col, a);
        }`,
    });
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 36, 60, true), material);
    pipe.frustumCulled = false;
    pipe.renderOrder = 6;
    return pipe;
  };
  const crown = glowSprite(halo, '#0d1420', 9);
  crown.material.blending = THREE.NormalBlending;
  crown.position.y = 12.2;
  crown.scale.set(10, 3.6, 1);
  root.add(sheet(0.2, 2.2, 0.95), sheet(0.42, 3.1, 0.5), crown);

  return {
    root,
    set(pose) {
      const spout = pose.weather.spout;
      root.visible = spout.alpha > 0.005;
      if (!root.visible) return;
      root.position.set(spout.x, 0, -0.1);
      shared.uSpin.value = spout.spin;
      shared.uAlpha.value = spout.alpha;
      shared.uLit.value = spout.lit;
      // Lifted, its foot hangs clear of the sea.
      shared.uBase.value = pose.sea.tide - 0.2 + spout.lift * 3.1;
      (crown.material as THREE.SpriteMaterial).opacity = spout.alpha * 0.8;
    },
  };
}
