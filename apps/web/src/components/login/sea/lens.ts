/**
 * The night as a photograph of a model would show it: what is far a little soft, what shines glowing, and all but the
 * puzzle soft while one is worked. The scene is drawn into a picture first, with the same colours as on the screen, and
 * the screen is made from that.
 */
import * as THREE from 'three';

export interface Look {
  /** The camera's near and far planes, in metres. */
  near: number;
  far: number;
  /** Distances from the camera at which things begin to go soft, and are as soft as they get. */
  from: number;
  to: number;
  /** How soft all but the focus is, 0 to 1; the focus is a circle in device pixels from the bottom left. */
  soft: number;
  focus: { x: number; y: number; radius: number };
}

export interface Lens {
  /** Where the scene is to be drawn. */
  target: THREE.WebGLRenderTarget;
  /** In device pixels. */
  resize(width: number, height: number): void;
  /** Lays what was drawn into `target` on the screen. */
  show(renderer: THREE.WebGLRenderer, look: Look): void;
  dispose(): void;
}

/** How much of the softness shows, both of what is far and of all but the puzzle: little, or it hides what is there. */
const BLUR = 0.1;

const VERTEX = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';

/** How far out of focus a pixel is, 0 to 1. The sky, which nothing was drawn over, stays sharp: its stars would be lost. */
const COC = `
  uniform sampler2D uDepth;
  uniform float uNear, uFar, uFrom, uTo;
  float coc(vec2 uv) {
    float d = texture2D(uDepth, uv).x;
    if (d >= 0.999999) return 0.0;
    float z = 2.0 * uNear * uFar / (uFar + uNear - (d * 2.0 - 1.0) * (uFar - uNear));
    return smoothstep(uFrom, uTo, z);
  }
`;

export function makeLens(): Lens {
  const target = new THREE.WebGLRenderTarget(2, 2, { samples: 4, depthTexture: new THREE.DepthTexture(2, 2, THREE.UnsignedIntType) });
  // Flagged as three.js flags a headset's picture: materials then tone map and encode into it as they do onto the
  // screen, and it keeps their bytes as they are.
  Object.assign(target, { isXRRenderTarget: true });
  target.texture.colorSpace = THREE.SRGBColorSpace;
  // Named, or its multisampled buffer would be made sRGB, which cannot be copied into it.
  target.texture.internalFormat = 'RGBA8';

  // Each pass over the screen costs the graphics chip dear, so there are few, and their blur is finished in the last.
  const picture = () => new THREE.WebGLRenderTarget(2, 2, { depthBuffer: false });
  /** Far things, their colour weighted by how soft they are. */
  const distant = picture();
  /** What shines, at smaller and smaller sizes. */
  const [bright, glowNear, glowFar] = [picture(), picture(), picture()];
  /** Everything, small: for behind a puzzle. */
  const [half, softened] = [picture(), picture()];
  const all = [distant, bright, glowNear, glowFar, half, softened];

  const triangle = new THREE.BufferGeometry();
  triangle.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const quad = new THREE.Mesh(triangle);
  quad.frustumCulled = false;
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const pass = (fragment: string, uniforms: Record<string, THREE.IUniform>) =>
    new THREE.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false, vertexShader: VERTEX, fragmentShader: `varying vec2 vUv;\n${fragment}` });
  const depth = () => ({ uDepth: { value: target.depthTexture }, uNear: { value: 1 }, uFar: { value: 100 }, uFrom: { value: 20 }, uTo: { value: 60 } });

  const gather = pass(
    `uniform sampler2D uScene; uniform vec2 uStep;
    ${COC}
    void main() {
      vec4 sum = vec4(0.0);
      for (int i = 0; i < 4; i++) {
        vec2 uv = vUv + uStep * vec2(i < 2 ? -1.0 : 1.0, mod(float(i), 2.0) < 1.0 ? -1.0 : 1.0);
        float c = coc(uv);
        sum += vec4(texture2D(uScene, uv).rgb * c, c);
      }
      gl_FragColor = sum * 0.25;
    }`,
    { uScene: { value: target.texture }, uStep: { value: new THREE.Vector2() }, ...depth() },
  );
  /** Half the size of what it is given, a little blurred. */
  const shrink = pass(
    `uniform sampler2D uFrom_; uniform vec2 uStep;
    void main() {
      vec4 sum = texture2D(uFrom_, vUv) * 4.0;
      sum += texture2D(uFrom_, vUv + uStep) + texture2D(uFrom_, vUv - uStep);
      sum += texture2D(uFrom_, vUv + vec2(uStep.x, -uStep.y)) + texture2D(uFrom_, vUv - vec2(uStep.x, -uStep.y));
      gl_FragColor = sum / 8.0;
    }`,
    { uFrom_: { value: null }, uStep: { value: new THREE.Vector2() } },
  );
  /** Only what burns white glows: flames and lamps. A sail or a face in the lantern's light comes just short of it. */
  const shine = pass(
    `uniform sampler2D uScene; uniform vec2 uStep;
    void main() {
      vec3 sum = vec3(0.0);
      for (int i = 0; i < 4; i++) {
        vec3 col = texture2D(uScene, vUv + uStep * vec2(i < 2 ? -1.0 : 1.0, mod(float(i), 2.0) < 1.0 ? -1.0 : 1.0)).rgb;
        float light = max(col.r, max(col.g, col.b));
        sum += col * smoothstep(0.966, 0.995, light);
      }
      gl_FragColor = vec4(sum * 0.25, 1.0);
    }`,
    { uScene: { value: target.texture }, uStep: { value: new THREE.Vector2() } },
  );
  const compose = pass(
    `uniform sampler2D uScene, uDistant, uGlowNear, uGlowFar, uSoftened;
    uniform float uSoft; uniform vec3 uFocus; uniform vec2 uSize;
    ${COC}
    /** A picture smoothed as it is laid: its middle and the four corners, \`spread\` of its own texels out. */
    vec4 smoothed(sampler2D from, float part, float spread) {
      vec2 o = part * spread / uSize;
      return (texture2D(from, vUv) * 2.0 + texture2D(from, vUv + o) + texture2D(from, vUv - o)
        + texture2D(from, vUv + vec2(o.x, -o.y)) + texture2D(from, vUv - vec2(o.x, -o.y))) / 6.0;
    }
    void main() {
      vec3 col = texture2D(uScene, vUv).rgb;
      float c = coc(vUv) * ${BLUR.toFixed(2)};
      if (c > 0.001) {
        vec4 far = smoothed(uDistant, 4.0, 1.3);
        if (far.a > 0.004) col = mix(col, far.rgb / far.a, c);
      }
      if (uSoft > 0.001) {
        float outside = uFocus.z > 0.0 ? smoothstep(uFocus.z, uFocus.z * 1.5, distance(vUv * uSize, uFocus.xy)) : 1.0;
        if (outside > 0.001) col = mix(col, (smoothed(uSoftened, 16.0, 0.6).rgb + smoothed(uSoftened, 16.0, 1.5).rgb) * 0.39, uSoft * outside);
      }
      vec3 glow = smoothed(uGlowNear, 8.0, 1.0).rgb * 0.32 + smoothed(uGlowFar, 16.0, 1.0).rgb * 0.6;
      gl_FragColor = vec4(1.0 - (1.0 - col) * (1.0 - clamp(glow, 0.0, 1.0)), 1.0);
    }`,
    {
      uScene: { value: target.texture },
      uDistant: { value: distant.texture },
      uGlowNear: { value: glowNear.texture },
      uGlowFar: { value: glowFar.texture },
      uSoftened: { value: softened.texture },
      uSoft: { value: 0 },
      uFocus: { value: new THREE.Vector3() },
      uSize: { value: new THREE.Vector2(1, 1) },
      ...depth(),
    },
  );

  const size = new THREE.Vector2(1, 1);
  const draw = (renderer: THREE.WebGLRenderer, material: THREE.ShaderMaterial, into: THREE.WebGLRenderTarget | null) => {
    quad.material = material;
    renderer.setRenderTarget(into);
    renderer.render(quad, flat);
  };
  const halve = (renderer: THREE.WebGLRenderer, from: THREE.WebGLRenderTarget, into: THREE.WebGLRenderTarget) => {
    shrink.uniforms.uFrom_!.value = from.texture;
    shrink.uniforms.uStep!.value.set(1 / from.width, 1 / from.height);
    draw(renderer, shrink, into);
  };
  /** Frames the picture behind a puzzle has been kept: it is too soft for a fresher one to show. */
  let kept = 0;

  return {
    target,
    resize(width, height) {
      size.set(width, height);
      target.setSize(width, height);
      const at = (part: number) => [Math.max(2, Math.round(width / part)), Math.max(2, Math.round(height / part))] as const;
      for (const one of [distant, bright]) one.setSize(...at(4));
      for (const one of [glowNear, half]) one.setSize(...at(8));
      for (const one of [glowFar, softened]) one.setSize(...at(16));
      kept = 0;
    },
    show(renderer, look) {
      for (const material of [gather, compose]) {
        const u = material.uniforms;
        u.uNear!.value = look.near;
        u.uFar!.value = look.far;
        u.uFrom!.value = look.from;
        u.uTo!.value = look.to;
      }
      gather.uniforms.uStep!.value.set(1 / size.x, 1 / size.y);
      draw(renderer, gather, distant);

      shine.uniforms.uStep!.value.set(1 / size.x, 1 / size.y);
      draw(renderer, shine, bright);
      halve(renderer, bright, glowNear);
      halve(renderer, glowNear, glowFar);

      if (look.soft <= 0.001) kept = 0;
      else {
        if (kept === 0) {
          halve(renderer, target, half);
          halve(renderer, half, softened);
        }
        kept = (kept + 1) % 3;
      }

      const u = compose.uniforms;
      u.uSoft!.value = look.soft * BLUR;
      u.uFocus!.value.set(look.focus.x, look.focus.y, look.focus.radius);
      u.uSize!.value.copy(size);
      draw(renderer, compose, null);
    },
    dispose() {
      for (const one of [target, ...all]) one.dispose();
      for (const material of [gather, shrink, shine, compose]) material.dispose();
      triangle.dispose();
    },
  };
}
