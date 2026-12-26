/**
 * A ring that fills, drawn in the scene itself so that nothing on the page repaints: the lantern's charge, and the light
 * being set going, which after Motion's "Hold to confirm" thickens and warms as it fills.
 */
import * as THREE from 'three';

export interface Ring {
  mesh: THREE.Mesh;
  /** `radius` is in the scene's metres; `shown` eases in and out by itself. */
  set(at: THREE.Vector3, radius: number, part: number, color: THREE.Color, swell: number, shown: boolean, seconds: number): void;
}

export function makeRing(): Ring {
  const uniforms = { uPart: { value: 0 }, uColor: { value: new THREE.Color() }, uAlpha: { value: 0 }, uWidth: { value: 0.12 } };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform float uPart, uAlpha, uWidth; uniform vec3 uColor;
      varying vec2 vAt;
      void main() {
        float r = length(vAt);
        float soft = fwidth(r);
        float band = 1.0 - smoothstep(uWidth * 0.5 - soft, uWidth * 0.5 + soft, abs(r - 0.82));
        // Clockwise from the top.
        float turn = fract(atan(vAt.x, vAt.y) / 6.2831853);
        float lit = step(turn, uPart) * step(0.001, uPart);
        vec4 col = mix(vec4(1.0, 1.0, 1.0, 0.16), vec4(uColor, 1.0), lit);
        gl_FragColor = vec4(col.rgb, col.a * band * uAlpha);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  mesh.renderOrder = 12;
  mesh.frustumCulled = false;
  let alpha = 0;

  return {
    mesh,
    set(at, radius, part, color, swell, shown, seconds) {
      alpha += ((shown ? 1 : 0) - alpha) * Math.min(1, seconds * 12);
      mesh.visible = alpha > 0.01;
      mesh.position.copy(at);
      mesh.scale.setScalar(radius);
      uniforms.uPart.value = part;
      uniforms.uColor.value.copy(color);
      uniforms.uAlpha.value = alpha;
      uniforms.uWidth.value = 0.11 + 0.09 * swell;
    },
  };
}
