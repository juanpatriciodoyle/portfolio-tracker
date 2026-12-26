/**
 * The round window on the mother while they are far off: her view is drawn straight to the screen, copied, and then
 * laid over the night as a circle with a rim, so that its colours are the scene's own.
 */
import * as THREE from 'three';

export interface Porthole {
  mesh: THREE.Mesh;
  /** Keeps what is on the screen at `at` (device pixels from the bottom left), `side` across. */
  keep(renderer: THREE.WebGLRenderer, at: THREE.Vector2, side: number): void;
  /** Where it is laid, in CSS pixels from the bottom left, and how far it has opened. */
  lay(x: number, y: number, radius: number, width: number, height: number, shown: number): void;
  dispose(): void;
}

export function makePorthole(): Porthole {
  const uniforms = { uSeen: { value: null as THREE.Texture | null }, uRect: { value: new THREE.Vector3() }, uSize: { value: new THREE.Vector2(1, 1) }, uAlpha: { value: 0 } };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    vertexShader: `
      uniform vec3 uRect; uniform vec2 uSize;
      varying vec2 vAt;
      void main() {
        vAt = position.xy * 1.12;
        gl_Position = vec4((uRect.xy + vAt * uRect.z) / uSize * 2.0 - 1.0, 0.0, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D uSeen; uniform float uAlpha;
      varying vec2 vAt;
      void main() {
        float d = length(vAt);
        if (d > 1.12) discard;
        vec3 col = d < 1.0 ? texture2D(uSeen, vAt * 0.5 + 0.5).rgb : vec3(0.02, 0.04, 0.08);
        // Darker towards the rim, then a fine warm ring of brass.
        col *= 1.0 - smoothstep(0.72, 1.0, d) * 0.35;
        col = mix(col, vec3(0.78, 0.62, 0.36), smoothstep(0.955, 0.985, d) * (1.0 - smoothstep(1.025, 1.055, d)));
        gl_FragColor = vec4(col, uAlpha * (1.0 - smoothstep(1.07, 1.12, d)));
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 90;
  mesh.visible = false;
  let texture: THREE.FramebufferTexture | null = null;

  return {
    mesh,
    keep(renderer, at, side) {
      if (!texture || texture.image.width !== side) {
        texture?.dispose();
        texture = new THREE.FramebufferTexture(side, side);
        texture.magFilter = texture.minFilter = THREE.LinearFilter;
        uniforms.uSeen.value = texture;
      }
      renderer.copyFramebufferToTexture(texture, at);
    },
    lay(x, y, radius, width, height, shown) {
      mesh.visible = shown > 0.01;
      uniforms.uRect.value.set(x, y, radius);
      uniforms.uSize.value.set(width, height);
      uniforms.uAlpha.value = shown;
    },
    dispose() {
      texture?.dispose();
    },
  };
}
