/** Colours, painted textures and materials for the sea scene. Colours start from the tokens in index.css. */
import * as THREE from 'three';
import { noise } from '../../../../lib/sea/math';
import { NOISE } from '../sky';

export { noise };

function token(name: string, fallback: string): string {
  const value = typeof document === 'undefined' ? '' : getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}

/** A token mixed towards grey and darkness: the night takes the saturation out of everything. */
export function muted(color: string, grey: number, dark: number): THREE.Color {
  const out = new THREE.Color(color);
  const hsl = { h: 0, s: 0, l: 0 };
  out.getHSL(hsl);
  return out.setHSL(hsl.h, hsl.s * (1 - grey), hsl.l * (1 - dark));
}

export function palette() {
  return {
    green: muted(token('--color-profit', '#10B981'), 0.15, 0.05),
    amber: muted(token('--color-warning', '#F59E0B'), 0.1, 0.04),
    dress: muted(token('--chart-color-6', '#06B6D4'), 0.45, 0.28),
    blood: new THREE.Color('#8f0f14'),
    warm: new THREE.Color('#ffb462'),
    lamp: new THREE.Color('#ffe2ad'),
    moon: new THREE.Color('#b9ccff'),
    hairGirl: new THREE.Color('#4a2c18'),
    shoe: new THREE.Color('#26211f'),
    // The people, in clay. His skin, hair, T-shirt, shorts and the mark on his chest; her skin, hair and the
    // ribbons of her tipoy; the girls' hair.
    fair: new THREE.Color('#c58a72'),
    flax: new THREE.Color('#b29a72'),
    ash: new THREE.Color('#725436'),
    tee: new THREE.Color('#d8d2c4'),
    olive: new THREE.Color('#545d3e'),
    mark: new THREE.Color('#d67f27'),
    honey: new THREE.Color('#c58c67'),
    ebony: new THREE.Color('#24150e'),
    ribbon: new THREE.Color('#a8352f'),
    gold: new THREE.Color('#cd9b36'),
    // The fisherman: weathered skin, white beard, grey hair and dark trousers.
    tanned: new THREE.Color('#a96b4a'),
    white: new THREE.Color('#c4bfb4'),
    grey: new THREE.Color('#8d8880'),
    navy: new THREE.Color('#2c3442'),
  };
}

export type Palette = ReturnType<typeof palette>;

/** The same small dice every time, so a texture is painted alike on every visit. */
export function dice(seed: number): () => number {
  let state = seed * 9301 + 49297;
  return () => {
    state = (state * 9301 + 49297) % 233280;
    return state / 233280;
  };
}

export function paint(width: number, height: number, draw: (context: CanvasRenderingContext2D) => void, repeat?: [number, number]): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d')!;
  draw(context);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  if (repeat) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(...repeat);
  }
  return texture;
}

function speckle(context: CanvasRenderingContext2D, width: number, height: number, count: number, light: string, dark: string, size: number, random: () => number) {
  for (let i = 0; i < count; i += 1) {
    context.fillStyle = random() < 0.5 ? light : dark;
    const s = size * (0.4 + random());
    context.fillRect(random() * width, random() * height, s, s);
  }
}

/** Boards running along u, each a little different, with grain and nail heads. */
export function planks(base: string, boards: number, seed: number, repeat?: [number, number]): THREE.CanvasTexture {
  return paint(
    512,
    512,
    (context) => {
      const random = dice(seed);
      const tall = 512 / boards;
      const color = new THREE.Color(base);
      for (let board = 0; board < boards; board += 1) {
        const shade = color.clone().offsetHSL(0, 0, (random() - 0.5) * 0.08);
        context.fillStyle = `#${shade.getHexString()}`;
        context.fillRect(0, board * tall, 512, tall);
        // Grain.
        context.strokeStyle = 'rgba(30,16,8,0.22)';
        context.lineWidth = 1;
        for (let line = 0; line < 9; line += 1) {
          const y = board * tall + random() * tall;
          context.beginPath();
          context.moveTo(0, y);
          context.bezierCurveTo(160, y + (random() - 0.5) * 6, 340, y + (random() - 0.5) * 6, 512, y);
          context.stroke();
        }
        context.fillStyle = 'rgba(12,6,3,0.75)';
        context.fillRect(0, board * tall, 512, 2.5);
        context.fillStyle = 'rgba(255,230,200,0.1)';
        context.fillRect(0, board * tall + 3, 512, 1.5);
        const joint = random() * 512;
        context.fillStyle = 'rgba(12,6,3,0.6)';
        context.fillRect(joint, board * tall, 2, tall);
        context.beginPath();
        context.arc(joint + 8, board * tall + tall / 2, 2.2, 0, Math.PI * 2);
        context.arc(joint - 8, board * tall + tall / 2, 2.2, 0, Math.PI * 2);
        context.fill();
      }
      speckle(context, 512, 512, 2400, 'rgba(255,240,220,0.05)', 'rgba(0,0,0,0.12)', 2, random);
    },
    repeat,
  );
}

/** Courses of dressed stone. */
export function blocks(base: string, seed: number, repeat?: [number, number]): THREE.CanvasTexture {
  return paint(
    512,
    512,
    (context) => {
      const random = dice(seed);
      context.fillStyle = '#2b2a2a';
      context.fillRect(0, 0, 512, 512);
      const color = new THREE.Color(base);
      for (let row = 0; row < 12; row += 1) {
        const tall = 512 / 12;
        let x = row % 2 === 0 ? -30 : 0;
        while (x < 512) {
          const wide = 52 + random() * 34;
          const shade = color.clone().offsetHSL(0, 0, (random() - 0.5) * 0.12);
          context.fillStyle = `#${shade.getHexString()}`;
          context.fillRect(x + 2, row * tall + 2, wide - 3, tall - 3);
          context.fillStyle = 'rgba(255,255,255,0.07)';
          context.fillRect(x + 2, row * tall + 2, wide - 3, 3);
          x += wide;
        }
      }
      speckle(context, 512, 512, 5200, 'rgba(255,255,255,0.08)', 'rgba(0,0,0,0.16)', 2.4, random);
    },
    repeat,
  );
}

export function grain(base: string, seed: number, amount: number, repeat?: [number, number]): THREE.CanvasTexture {
  return paint(
    256,
    256,
    (context) => {
      const random = dice(seed);
      context.fillStyle = base;
      context.fillRect(0, 0, 256, 256);
      speckle(context, 256, 256, amount, 'rgba(255,255,255,0.09)', 'rgba(0,0,0,0.2)', 2.2, random);
    },
    repeat,
  );
}

export function shingles(base: string, seed: number): THREE.CanvasTexture {
  return paint(
    256,
    256,
    (context) => {
      const random = dice(seed);
      const color = new THREE.Color(base);
      context.fillStyle = '#17100c';
      context.fillRect(0, 0, 256, 256);
      for (let row = 0; row < 10; row += 1) {
        for (let column = -1; column < 12; column += 1) {
          const shade = color.clone().offsetHSL(0, 0, (random() - 0.5) * 0.09);
          context.fillStyle = `#${shade.getHexString()}`;
          const x = column * 24 + (row % 2) * 12;
          context.beginPath();
          context.roundRect(x + 1, row * 26, 22, 30, [0, 0, 9, 9]);
          context.fill();
        }
      }
      speckle(context, 256, 256, 1400, 'rgba(255,255,255,0.06)', 'rgba(0,0,0,0.2)', 2, random);
    },
    [3, 1],
  );
}

export function canvasCloth(seed: number): THREE.CanvasTexture {
  return paint(512, 512, (context) => {
    const random = dice(seed);
    context.fillStyle = '#d9d0bd';
    context.fillRect(0, 0, 512, 512);
    context.strokeStyle = 'rgba(110,96,74,0.5)';
    context.lineWidth = 2;
    // Seams between the strips of cloth, and the stitching.
    for (let x = 64; x < 512; x += 64) {
      context.beginPath();
      context.moveTo(x, 0);
      context.lineTo(x, 512);
      context.stroke();
      context.setLineDash([4, 6]);
      context.beginPath();
      context.moveTo(x + 5, 0);
      context.lineTo(x + 5, 512);
      context.stroke();
      context.setLineDash([]);
    }
    for (const [x, y, w, h] of [
      [110, 300, 46, 40],
      [330, 130, 34, 30],
    ] as const) {
      context.fillStyle = 'rgba(150,132,104,0.55)';
      context.fillRect(x, y, w, h);
      context.strokeRect(x, y, w, h);
    }
    speckle(context, 512, 512, 9000, 'rgba(255,255,255,0.12)', 'rgba(80,66,46,0.16)', 1.8, random);
  });
}

/**
 * Lets everything solid under `root` cast shadows and take them: not what is see-through or drawn by a shader of its
 * own, nor anything, with all it holds, marked `userData.noShadow`.
 */
export function solid(root: THREE.Object3D): void {
  if (root.userData.noShadow) return;
  const part = root as THREE.Mesh;
  if (part.isMesh && [part.material].flat().every((material) => (material as THREE.MeshStandardMaterial).isMeshStandardMaterial && !material.transparent)) {
    part.castShadow = true;
    part.receiveShadow = true;
  }
  for (const child of root.children) solid(child);
}

/** A weathered boulder: broad lumps, sharper ledges and grit, darker under water. `at` is where it will lie. */
export function boulder(radius: number, seed: number, material: THREE.Material, at: THREE.Vector3): THREE.Mesh {
  const geometry = new THREE.IcosahedronGeometry(radius, radius > 0.8 ? 14 : 8);
  const position = geometry.attributes.position!;
  const shade = new Float32Array(position.count * 3);
  const point = new THREE.Vector3();
  for (let i = 0; i < position.count; i += 1) {
    point.fromBufferAttribute(position, i).normalize();
    const broad = noise(point.x * 1.6 + seed, point.y * 1.6, point.z * 1.6);
    const ledge = Math.abs(noise(point.x * 3.3, point.y * 5.5 + seed, point.z * 3.3) - 0.5);
    const grit = noise(point.x * 9, point.y * 9, point.z * 9 + seed);
    point.multiplyScalar(radius * (0.66 + broad * 0.7 - ledge * 0.28 + grit * 0.06));
    point.y *= 0.72;
    position.setXYZ(i, point.x, point.y, point.z);
    const under = Math.min(1, Math.max(0, (-(point.y + at.y) - 0.05) / 1.6));
    shade.fill((0.75 + grit * 0.5 - ledge * 0.35) * (1 - under * under * (3 - 2 * under) * 0.9), i * 3, i * 3 + 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(shade, 3));
  geometry.computeVertexNormals();
  const out = mesh(geometry, material);
  out.position.copy(at);
  return out;
}

/**
 * Moonlight broken up by the surface, dancing over whatever lies under it: added to a material below the water.
 */
export function caustics<T extends THREE.MeshStandardMaterial>(material: T, time: { value: number }, strength = 0.4): T {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSeaTime = time;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPlace;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 place = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          place = instanceMatrix * place;
        #endif
        vPlace = (modelMatrix * place).xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uSeaTime;\nvarying vec3 vPlace;\n${NOISE}`)
      .replace(
        '#include <opaque_fragment>',
        `// Height counts too, or on a steep bank the web would stretch into streaks.
        vec2 onto = vec2(vPlace.x, vPlace.z - vPlace.y);
        float one = noise(onto * 3.1 + vec2(uSeaTime * 0.62, uSeaTime * 0.38));
        float two = noise(onto * 4.3 - vec2(uSeaTime * 0.41, uSeaTime * 0.56));
        float web = pow(1.0 - abs(one - two), 16.0) * noise(onto * 0.9 + uSeaTime * 0.12);
        outgoingLight += diffuseColor.rgb * vec3(0.55, 0.8, 1.0) * web * smoothstep(-0.05, -0.6, vPlace.y) * ${strength.toFixed(2)};
        #include <opaque_fragment>`,
      );
  };
  material.customProgramCacheKey = () => `caustics-${strength}`;
  return material;
}

/** A soft round light, for halos and particles. */
export function halo(): THREE.CanvasTexture {
  return paint(128, 128, (context) => {
    const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.18, 'rgba(255,255,255,0.62)');
    gradient.addColorStop(0.45, 'rgba(255,255,255,0.16)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 128, 128);
  });
}

export function glowSprite(map: THREE.Texture, color: THREE.ColorRepresentation, size: number): THREE.Sprite {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
  sprite.scale.setScalar(size);
  sprite.renderOrder = 8;
  return sprite;
}

export function standard(color: THREE.ColorRepresentation, options: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0, ...options });
}

export function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const out = new THREE.Mesh(geometry, material);
  out.position.set(x, y, z);
  return out;
}

export function box(width: number, height: number, depth: number, material: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  return mesh(new THREE.BoxGeometry(width, height, depth), material, x, y, z);
}

export function cylinder(top: number, bottom: number, height: number, material: THREE.Material, x = 0, y = 0, z = 0, sides = 12): THREE.Mesh {
  return mesh(new THREE.CylinderGeometry(top, bottom, height, sides), material, x, y, z);
}

/** A rounded, tapered limb hanging from its joint: `from` thick at the top, `to` at the end. */
export function limb(from: number, to: number, length: number, sides = 10): THREE.LatheGeometry {
  const points: THREE.Vector2[] = [];
  for (let i = 0; i <= 4; i += 1) {
    const angle = -Math.PI / 2 + (i / 4) * (Math.PI / 2);
    points.push(new THREE.Vector2(Math.cos(angle) * to, -length + Math.sin(angle) * to));
  }
  for (let i = 0; i <= 4; i += 1) {
    const angle = (i / 4) * (Math.PI / 2);
    points.push(new THREE.Vector2(Math.cos(angle) * from, Math.sin(angle) * from));
  }
  return new THREE.LatheGeometry(points, sides);
}

/** A rope or rail along a few points. */
export function rope(points: [number, number, number][], radius: number, material: THREE.Material, parts = 24): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point)));
  return mesh(new THREE.TubeGeometry(curve, parts, radius, 6, false), material);
}
