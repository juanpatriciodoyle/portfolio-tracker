/**
 * A great white, built to its true proportions: conical snout, deep body, narrow tail stock and crescent tail, slate
 * back and white belly with the ragged line between them, five gill slits, black eye, rows of teeth on a jaw that drops,
 * and old scars. Its own metres, head at the origin and nose towards +x; it swims from the tail.
 */
import * as THREE from 'three';
import type { SharkPose } from '../../../../lib/sea/pose';
import { sharkTurn } from '../../../../lib/sea/strike';
import { dice, glowSprite, mesh, paint } from './materials';

const LENGTH = 4.4;
/** The place along the body, from snout (0) to tail (1), that sits at the origin. */
const HEAD = 0.2;

const AT = [0, 0.02, 0.06, 0.12, 0.2, 0.3, 0.4, 0.5, 0.6, 0.72, 0.82, 0.9, 0.96, 1];
const TOP = [0.002, 0.021, 0.043, 0.067, 0.092, 0.113, 0.118, 0.107, 0.089, 0.06, 0.037, 0.02, 0.016, 0.017];
const BELLY = [0.002, 0.014, 0.031, 0.049, 0.071, 0.093, 0.099, 0.09, 0.07, 0.045, 0.028, 0.017, 0.013, 0.015];
const SIDE = [0.002, 0.018, 0.037, 0.056, 0.078, 0.095, 0.098, 0.087, 0.069, 0.045, 0.029, 0.027, 0.022, 0.004];

/** A smooth curve through the profile's points. */
function profile(values: number[], s: number): number {
  let i = 0;
  while (i < AT.length - 2 && s > AT[i + 1]!) i += 1;
  const [a, b] = [AT[i]!, AT[i + 1]!];
  const t = THREE.MathUtils.clamp((s - a) / (b - a), 0, 1);
  const slope = (k: number) => {
    const low = Math.max(0, k - 1);
    const high = Math.min(AT.length - 1, k + 1);
    return ((values[high]! - values[low]!) / (AT[high]! - AT[low]!)) * (b - a);
  };
  const t2 = t * t;
  const t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * values[i]! + (t3 - 2 * t2 + t) * slope(i) + (-2 * t3 + 3 * t2) * values[i + 1]! + (t3 - t2) * slope(i + 1);
}

const xAt = (s: number) => (HEAD - s) * LENGTH;
/** How deep the roof of the mouth is cut into the head. */
const gape = (s: number) => 0.006 + 0.03 * THREE.MathUtils.smoothstep(s, 0.02, 0.19);
const MOUTH = { from: 0.03, hinge: 0.215 };

/** A skin stretched over stations along a body, `at` giving each point round it. */
export function loft(stations: number, rings: number, from: number, to: number, at: (s: number, angle: number) => [number, number, number], arc: [number, number] = [0, Math.PI * 2]) {
  const points: number[] = [];
  const uvs: number[] = [];
  const faces: number[] = [];
  for (let i = 0; i <= stations; i += 1) {
    const s = from + ((to - from) * i) / stations;
    for (let j = 0; j <= rings; j += 1) {
      const angle = arc[0] + ((arc[1] - arc[0]) * j) / rings;
      points.push(...at(s, angle));
      uvs.push(s, angle / (Math.PI * 2));
    }
  }
  for (let i = 0; i < stations; i += 1) {
    for (let j = 0; j < rings; j += 1) {
      const a = i * (rings + 1) + j;
      const b = a + rings + 1;
      faces.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  // Where the skin closes on itself the two edges share one direction, or a seam shows.
  if (arc[1] - arc[0] >= Math.PI * 2 - 0.001) {
    const normal = geometry.attributes.normal!;
    for (let i = 0; i <= stations; i += 1) {
      const first = i * (rings + 1);
      const last = first + rings;
      const n = new THREE.Vector3(normal.getX(first) + normal.getX(last), normal.getY(first) + normal.getY(last), normal.getZ(first) + normal.getZ(last)).normalize();
      normal.setXYZ(first, n.x, n.y, n.z);
      normal.setXYZ(last, n.x, n.y, n.z);
    }
  }
  return geometry;
}

const round = (value: number, power: number) => Math.sign(value) * Math.abs(value) ** power;

const body = () =>
  loft(84, 40, 0.001, 1, (s, angle) => {
    const up = Math.cos(angle);
    let low = profile(BELLY, s);
    // The lower jaw is its own piece: the head stops at the roof of the mouth.
    if (s > MOUTH.from && s < MOUTH.hinge) low = THREE.MathUtils.lerp(low, gape(s), THREE.MathUtils.smoothstep(s, MOUTH.from, MOUTH.from + 0.012) * (1 - THREE.MathUtils.smoothstep(s, MOUTH.hinge - 0.025, MOUTH.hinge)));
    return [xAt(s), round(up, 0.92) * (up >= 0 ? profile(TOP, s) : low) * LENGTH, round(Math.sin(angle), 0.95) * profile(SIDE, s) * LENGTH];
  });

/** Slate back, white belly, the ragged line between them, gills, scars. `v` runs from the spine round to the spine. */
function hide(): THREE.CanvasTexture {
  const texture = paint(1024, 512, (context) => {
    const random = dice(31);
    const back = context.createLinearGradient(0, 0, 0, 256);
    back.addColorStop(0, '#2c343c');
    back.addColorStop(0.45, '#46525c');
    back.addColorStop(1, '#6b7881');
    context.fillStyle = back;
    context.fillRect(0, 0, 1024, 256);
    context.save();
    context.translate(0, 512);
    context.scale(1, -1);
    context.fillRect(0, 0, 1024, 256);
    context.restore();
    // Mottling over the back.
    for (let i = 0; i < 900; i += 1) {
      const y = random() * 150;
      context.fillStyle = random() < 0.5 ? 'rgba(20,26,32,0.14)' : 'rgba(150,164,176,0.07)';
      for (const at of [y, 512 - y]) {
        context.beginPath();
        context.ellipse(random() * 1024, at, 3 + random() * 14, 2 + random() * 6, 0, 0, Math.PI * 2);
        context.fill();
      }
    }
    // The white belly and its jagged edge, mirrored.
    const edge: [number, number][] = [];
    for (let x = 0; x <= 1024; x += 16) {
      const s = x / 1024;
      const line = s < 0.12 ? 0.3 : s < 0.34 ? 0.335 : s < 0.72 ? 0.36 : 0.4;
      edge.push([x, (line + (random() - 0.5) * 0.045 + Math.sin(s * 34) * 0.012) * 512]);
    }
    context.fillStyle = '#dde1e1';
    context.shadowColor = '#dde1e1';
    context.shadowBlur = 5;
    context.beginPath();
    context.moveTo(0, edge[0]![1]);
    for (const [x, y] of edge) context.lineTo(x, y);
    for (const [x, y] of [...edge].reverse()) context.lineTo(x, 512 - y);
    context.fill();
    context.shadowBlur = 0;
    for (let i = 0; i < 260; i += 1) {
      context.fillStyle = 'rgba(120,132,140,0.12)';
      context.fillRect(random() * 1024, 185 + random() * 142, 3 + random() * 9, 2 + random() * 3);
    }
    // Five gill slits on each side.
    for (let gill = 0; gill < 5; gill += 1) {
      const x = (0.228 + gill * 0.019) * 1024;
      for (const flip of [false, true]) {
        const y = (v: number) => (flip ? 512 - v * 512 : v * 512);
        for (const [color, width, offset] of [
          ['rgba(10,12,16,0.92)', 4.5, 0],
          ['rgba(235,240,242,0.28)', 2, 5],
        ] as const) {
          context.strokeStyle = color;
          context.lineWidth = width;
          context.beginPath();
          context.moveTo(x + offset - 3, y(0.19));
          context.quadraticCurveTo(x + offset + 13, y(0.285), x + offset - 1, y(0.385));
          context.stroke();
        }
      }
    }
    // Old scars.
    context.strokeStyle = 'rgba(214,222,226,0.55)';
    for (const [x, y, dx, dy, width] of [
      [120, 72, 70, 16, 2],
      [132, 66, 58, 15, 1.4],
      [430, 112, 54, -28, 1.6],
      [560, 60, 30, 22, 1.2],
      [300, 440, 82, -12, 1.8],
      [665, 420, 40, 18, 1.4],
      [70, 150, 36, -10, 1.3],
    ] as const) {
      context.lineWidth = width;
      context.beginPath();
      context.moveTo(x, y);
      context.quadraticCurveTo(x + dx / 2, y + dy / 2 + 5, x + dx, y + dy);
      context.stroke();
    }
    // Nostrils and the dark about the eyes.
    context.fillStyle = 'rgba(8,10,12,0.9)';
    for (const y of [116, 396]) {
      context.beginPath();
      context.ellipse(46, y, 6, 3, 0.4, 0, Math.PI * 2);
      context.fill();
    }
    context.fillStyle = 'rgba(12,15,18,0.55)';
    for (const y of [104, 408]) {
      context.beginPath();
      context.ellipse(0.086 * 1024, y, 14, 12, 0, 0, Math.PI * 2);
      context.fill();
    }
    for (let i = 0; i < 9000; i += 1) {
      context.fillStyle = random() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.08)';
      context.fillRect(random() * 1024, random() * 512, 2, 2);
    }
  });
  texture.flipY = false;
  return texture;
}

/** A fin drawn as an outline in the shark's side view, with a soft edge. */
export function fin(outline: (shape: THREE.Shape) => void, thickness = 0.04): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  outline(shape);
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.018, bevelSegments: 2, curveSegments: 18 });
  geometry.translate(0, 0, -thickness / 2);
  return geometry;
}

export interface SharkModel {
  root: THREE.Group;
  set(pose: SharkPose): void;
}

export function makeShark(halo: THREE.Texture): SharkModel {
  const root = new THREE.Group();
  const swim = { uSwim: { value: 0 } };
  /** How much of it shows through the water. */
  const seen = { uSeen: { value: 0 } };
  const skin = hide();

  /** Wet skin that bends from the tail, with a little moonlight along its edges so it reads in the deep. */
  const wet = (parameters: THREE.MeshPhysicalMaterialParameters, bends: boolean) => {
    const material = new THREE.MeshPhysicalMaterial({ roughness: 0.4, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.28, transparent: true, ...parameters });
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uSwim = swim.uSwim;
      shader.uniforms.uSeen = seen.uSeen;
      // The height in the world, for knowing what is under the water.
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vHeight;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvHeight = (modelMatrix * vec4(transformed, 1.0)).y;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSeen;\nvarying float vHeight;');
      if (bends) {
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nuniform float uSwim;')
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
            float along = clamp(${HEAD.toFixed(3)} - position.x / ${LENGTH.toFixed(3)}, 0.0, 1.3);
            float bend = smoothstep(0.22, 1.08, along);
            transformed.z += (0.012 + 0.34 * bend * bend) * sin(uSwim - along * 5.4);`,
          );
      }
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `#include <opaque_fragment>
        float rim = pow(1.0 - saturate(abs(dot(normalize(vViewPosition), normal))), 2.6);
        gl_FragColor.rgb += vec3(0.16, 0.27, 0.44) * rim * 0.75;
        // Under the water it is all but lost in the dark, until a light finds it.
        float under = smoothstep(0.1, -0.45, vHeight);
        gl_FragColor.a *= mix(1.0, mix(0.07, 1.0, uSeen), under);
        gl_FragColor.rgb *= mix(1.0, mix(0.35, 1.15, uSeen), under);`,
      );
    };
    material.customProgramCacheKey = () => (bends ? 'shark-bends' : 'shark-still');
    return material;
  };

  const flesh = wet({ map: skin, emissive: '#ffffff', emissiveMap: skin, emissiveIntensity: 0.055 }, true);
  const slate = wet({ color: '#46525c', emissive: '#46525c', emissiveIntensity: 0.07, side: THREE.DoubleSide }, true);
  const pale = wet({ map: skin, emissive: '#ffffff', emissiveMap: skin, emissiveIntensity: 0.055 }, false);
  const maw = wet({ color: '#4a0d12', roughness: 0.55, side: THREE.DoubleSide, emissive: '#4a0d12', emissiveIntensity: 0.25 }, false);
  const ivory = wet({ color: '#efe9da', roughness: 0.28, emissive: '#efe9da', emissiveIntensity: 0.18 }, false);
  const black = wet({ color: '#050506', roughness: 0.06, clearcoat: 1 }, false);
  const materials = [flesh, slate, pale, maw, ivory, black];

  root.add(new THREE.Mesh(body(), flesh));

  // Fins. The dorsal, tail and the small ones stand in the middle plane.
  const upright: THREE.BufferGeometry[] = [
    fin((f) => {
      f.moveTo(-0.5, 0.42);
      f.bezierCurveTo(-0.75, 0.7, -0.92, 1.0, -1.16, 1.1);
      f.bezierCurveTo(-1.07, 0.9, -1.05, 0.68, -1.27, 0.47);
      f.lineTo(-0.5, 0.42);
    }, 0.05),
    fin((f) => {
      f.moveTo(-2.34, 0.2);
      f.quadraticCurveTo(-2.52, 0.34, -2.66, 0.34);
      f.quadraticCurveTo(-2.6, 0.24, -2.68, 0.16);
      f.lineTo(-2.34, 0.2);
    }, 0.025),
    fin((f) => {
      f.moveTo(-2.46, -0.14);
      f.quadraticCurveTo(-2.66, -0.3, -2.8, -0.31);
      f.quadraticCurveTo(-2.73, -0.2, -2.79, -0.11);
      f.lineTo(-2.46, -0.14);
    }, 0.025),
    // The crescent: the upper lobe a little longer than the lower.
    fin((f) => {
      f.moveTo(-3.24, 0.08);
      f.bezierCurveTo(-3.6, 0.34, -3.82, 0.72, -4.14, 1.02);
      f.bezierCurveTo(-4.03, 0.6, -3.84, 0.2, -3.7, 0.01);
      f.bezierCurveTo(-3.82, -0.2, -3.93, -0.46, -4, -0.76);
      f.bezierCurveTo(-3.72, -0.52, -3.48, -0.2, -3.24, -0.07);
      f.lineTo(-3.24, 0.08);
    }, 0.05),
  ];
  for (const geometry of upright) root.add(new THREE.Mesh(geometry, slate));

  for (const side of [-1, 1]) {
    const pectoral = fin((f) => {
      f.moveTo(0.02, 0);
      f.bezierCurveTo(-0.28, -0.3, -0.52, -0.74, -0.96, -0.98);
      f.bezierCurveTo(-0.72, -0.62, -0.62, -0.3, -0.58, 0);
      f.lineTo(0.02, 0);
    }, 0.035);
    pectoral.rotateX(-side * 0.82);
    pectoral.translate(-0.32, -0.26, side * 0.34);
    const pelvic = fin((f) => {
      f.moveTo(0, 0);
      f.quadraticCurveTo(-0.14, -0.2, -0.36, -0.27);
      f.quadraticCurveTo(-0.28, -0.12, -0.3, 0);
      f.lineTo(0, 0);
    }, 0.02);
    pelvic.rotateX(-side * 0.7);
    pelvic.translate(-1.86, -0.24, side * 0.15);
    root.add(new THREE.Mesh(pectoral, slate), new THREE.Mesh(pelvic, slate));
    // The keel on the tail stock.
    const ridge = mesh(new THREE.SphereGeometry(0.1, 10, 6), slate, 0, 0, 0);
    ridge.geometry.scale(3, 0.22, 0.7);
    ridge.geometry.translate(xAt(0.91), 0, side * 0.1);
    root.add(ridge);
  }

  // Eyes, black, with a point of light.
  for (const side of [-1, 1]) {
    const at = [xAt(0.086), 0.11, side * profile(SIDE, 0.086) * LENGTH * 0.9] as const;
    root.add(mesh(new THREE.SphereGeometry(0.052, 14, 12), black, ...at));
    root.add(mesh(new THREE.SphereGeometry(0.01, 6, 6), ivory, at[0] + 0.018, at[1] + 0.022, at[2] + side * 0.046));
  }

  // The roof of the mouth, then the jaw that drops from its hinge.
  const roof = loft(16, 10, MOUTH.from, MOUTH.hinge, (s, angle) => [xAt(s), -gape(s) * LENGTH * 0.94, Math.sin(angle) * profile(SIDE, s) * LENGTH * 0.86], [-Math.PI / 2, Math.PI / 2]);
  root.add(new THREE.Mesh(roof, maw));

  const pivot = new THREE.Group();
  const hinge = new THREE.Vector3(xAt(MOUTH.hinge), -0.13, 0);
  pivot.position.copy(hinge);
  const lower = loft(
    18,
    20,
    MOUTH.from + 0.012,
    MOUTH.hinge,
    (s, angle) => {
      const down = -Math.cos(angle);
      const deep = gape(s) + (profile(BELLY, s) - gape(s)) * down;
      return [xAt(s), -deep * LENGTH, Math.sin(angle) * profile(SIDE, s) * LENGTH * 0.965];
    },
    [Math.PI / 2, (Math.PI * 3) / 2],
  );
  // The jaw is painted with the belly half of the hide.
  lower.translate(-hinge.x, -hinge.y, 0);
  const floor = loft(16, 10, MOUTH.from + 0.012, MOUTH.hinge, (s, angle) => [xAt(s), -gape(s) * LENGTH, Math.sin(angle) * profile(SIDE, s) * LENGTH * 0.9], [-Math.PI / 2, Math.PI / 2]);
  floor.translate(-hinge.x, -hinge.y, 0);
  pivot.add(new THREE.Mesh(lower, pale), new THREE.Mesh(floor, maw));
  root.add(pivot);

  // Teeth: a row round each jaw, and a second coming up behind it.
  const tooth = new THREE.ConeGeometry(0.03, 0.1, 3);
  const rows = (into: THREE.Object3D, dir: 1 | -1, offset: THREE.Vector3) => {
    const places: THREE.Matrix4[] = [];
    const turn = new THREE.Quaternion();
    const down = new THREE.Euler(dir < 0 ? Math.PI : 0, 0, 0);
    const random = dice(dir < 0 ? 5 : 8);
    for (const [inset, size] of [
      [0.9, 1],
      [0.72, 0.62],
    ] as const) {
      const add = (s: number, z: number, scale: number) => {
        turn.setFromEuler(down);
        const place = new THREE.Vector3(xAt(s), -gape(s) * LENGTH + dir * 0.036 * scale, z).sub(offset);
        places.push(new THREE.Matrix4().compose(place, turn, new THREE.Vector3(scale, scale * (0.85 + random() * 0.35), scale)));
      };
      for (let s = MOUTH.from + 0.02; s < 0.17; s += 0.0105) {
        const z = profile(SIDE, s) * LENGTH * inset;
        const scale = size * (1.05 - Math.max(0, s - 0.08) * 4.2);
        add(s, z, scale);
        add(s, -z, scale);
      }
      // Across the front.
      for (let i = -3; i <= 3; i += 1) add(MOUTH.from + 0.014, (i / 3) * profile(SIDE, MOUTH.from + 0.014) * LENGTH * inset, size * 0.8);
    }
    const teeth = new THREE.InstancedMesh(tooth, ivory, places.length);
    places.forEach((matrix, index) => teeth.setMatrixAt(index, matrix));
    into.add(teeth);
  };
  rows(root, -1, new THREE.Vector3());
  rows(pivot, 1, hinge);

  root.traverse((part) => {
    part.renderOrder = 2;
    part.frustumCulled = false;
  });

  // Its eyes catch the lantern and throw it back.
  const shines = [-1, 1].map((side) => {
    const shine = glowSprite(halo, '#d4ff9a', 0.32);
    shine.position.set(xAt(0.086) + 0.02, 0.11, side * (profile(SIDE, 0.086) * LENGTH * 0.9 + 0.07));
    shine.renderOrder = 9;
    root.add(shine);
    return shine;
  });

  return {
    root,
    set(pose) {
      root.visible = pose.alpha > 0.005;
      if (!root.visible) return;
      root.position.set(pose.x, pose.y, pose.z);
      const turn = sharkTurn(pose.yaw, pose.pitch, pose.roll);
      root.rotation.set(turn.about, turn.upright, turn.nose, 'YZX');
      pivot.rotation.z = -Math.max(0, pose.jaw) * 0.62;
      swim.uSwim.value = pose.swim;
      seen.uSeen.value = pose.seen;
      for (const material of materials) material.opacity = pose.alpha;
      for (const shine of shines) {
        (shine.material as THREE.SpriteMaterial).opacity = pose.eyes * pose.alpha * 0.85;
        shine.visible = pose.eyes > 0.02;
      }
    },
  };
}
