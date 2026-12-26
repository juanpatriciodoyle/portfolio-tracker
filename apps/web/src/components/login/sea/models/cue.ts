/**
 * A key is shown on the thing itself: the rest of the screen goes dark round a soft hole about it, with a ring that
 * pulses. Drawn over everything, and pulsed by the sea's own time.
 */
import * as THREE from 'three';
import type { Pose } from '../../../../lib/sea/pose';

export interface CueModel {
  root: THREE.Group;
  set(pose: Pose): void;
}

/** How dark the rest goes at most. */
const DARK = 0.55;
/** The hole: metres round the thing, kept between these shares of half the screen's height. */
const HOLE = { radius: 1.5, least: 0.14, most: 0.42 } as const;

export function makeCue(): CueModel {
  // One triangle that covers the screen.
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const uniforms = { uAt: { value: new THREE.Vector3() }, uAlpha: { value: 0 }, uTime: { value: 0 } };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    vertexShader: `
      uniform vec3 uAt;
      varying vec2 vFrom;
      varying float vHole;
      void main() {
        gl_Position = vec4(position.xy, 0.0, 1.0);
        // Where the thing falls on the screen and how large a metre is there, in half screen heights.
        vec4 clip = projectionMatrix * viewMatrix * vec4(uAt, 1.0);
        float wide = projectionMatrix[1][1] / projectionMatrix[0][0];
        vFrom = (position.xy - clip.xy / clip.w) * vec2(wide, 1.0);
        vHole = clamp(${HOLE.radius.toFixed(2)} * projectionMatrix[1][1] / clip.w, ${HOLE.least.toFixed(2)}, ${HOLE.most.toFixed(2)});
      }`,
    fragmentShader: `
      uniform float uAlpha, uTime;
      varying vec2 vFrom;
      varying float vHole;
      void main() {
        float far = length(vFrom) / vHole;
        float soft = fwidth(far);
        float pulse = 0.5 + 0.5 * sin(uTime * 5.0);
        float dark = smoothstep(0.85, 1.55, far) * ${DARK.toFixed(2)};
        float off = far - (1.02 + 0.09 * pulse);
        // A thin bright ring with a faint bloom round it.
        float thin = off / max(0.028, soft);
        float wide = off / 0.14;
        float ring = exp(-thin * thin) * (0.85 - 0.3 * pulse) + exp(-wide * wide) * 0.14;
        vec3 col = mix(vec3(0.004, 0.01, 0.022), vec3(1.0, 0.87, 0.64), clamp(ring, 0.0, 1.0));
        gl_FragColor = vec4(col, max(dark, ring) * uAlpha);
      }`,
  });
  const veil = new THREE.Mesh(geometry, material);
  veil.name = 'cue-veil';
  veil.frustumCulled = false;
  // Over the round window on her (90), under the fade between nights (100).
  veil.renderOrder = 95;
  const root = new THREE.Group();
  root.add(veil);

  return {
    root,
    set(pose) {
      const { x, y, z, alpha } = pose.cue;
      root.visible = alpha > 0.01;
      uniforms.uAt.value.set(x, y, z);
      uniforms.uAlpha.value = alpha;
      uniforms.uTime.value = pose.time;
    },
  };
}
