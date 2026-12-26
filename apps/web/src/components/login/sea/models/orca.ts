/**
 * An orca: the blunt head, the tall upright fin, black above and white below, the white patch behind the eye and the
 * grey saddle behind the fin. Its own metres, head at the origin and nose towards +x; it swims up and down.
 */
import * as THREE from 'three';
import type { Pose } from '../../../../lib/sea/pose';
import { dice, mesh, paint } from './materials';
import { fin, loft } from './shark';

export interface OrcaModel {
  root: THREE.Group;
  set(pose: Pose): void;
}

const LENGTH = 4.8;
const HEAD = 0.17;
const AT = [0, 0.025, 0.07, 0.15, 0.25, 0.36, 0.48, 0.6, 0.72, 0.83, 0.91, 1];
const TOP = [0.012, 0.05, 0.085, 0.115, 0.132, 0.136, 0.126, 0.103, 0.072, 0.042, 0.021, 0.014];
const BELLY = [0.01, 0.04, 0.066, 0.093, 0.115, 0.122, 0.112, 0.088, 0.058, 0.034, 0.018, 0.012];
const SIDE = [0.014, 0.052, 0.082, 0.103, 0.118, 0.12, 0.108, 0.086, 0.057, 0.03, 0.015, 0.011];

function profile(values: number[], s: number): number {
  let i = 0;
  while (i < AT.length - 2 && s > AT[i + 1]!) i += 1;
  const part = THREE.MathUtils.clamp((s - AT[i]!) / (AT[i + 1]! - AT[i]!), 0, 1);
  return THREE.MathUtils.lerp(values[i]!, values[i + 1]!, part * part * (3 - 2 * part));
}

const xAt = (s: number) => (HEAD - s) * LENGTH;

/** Black, with the white below and the patches. `v` runs from the spine round the belly and back to the spine. */
function hide(): THREE.CanvasTexture {
  const texture = paint(1024, 512, (context) => {
    const random = dice(73);
    context.fillStyle = '#0c0f14';
    context.fillRect(0, 0, 1024, 512);
    context.fillStyle = '#e9eef2';
    // The chin, throat and belly, with the flank patch running up towards the tail.
    context.beginPath();
    context.moveTo(8, 0.44 * 512);
    context.bezierCurveTo(150, 0.33 * 512, 300, 0.39 * 512, 500, 0.4 * 512);
    context.bezierCurveTo(580, 0.39 * 512, 640, 0.27 * 512, 760, 0.24 * 512);
    context.bezierCurveTo(740, 0.36 * 512, 700, 0.45 * 512, 660, 0.47 * 512);
    context.lineTo(660, 0.53 * 512);
    context.bezierCurveTo(700, 0.55 * 512, 740, 0.64 * 512, 760, 0.76 * 512);
    context.bezierCurveTo(640, 0.73 * 512, 580, 0.61 * 512, 500, 0.6 * 512);
    context.bezierCurveTo(300, 0.61 * 512, 150, 0.67 * 512, 8, 0.56 * 512);
    context.fill();
    for (const v of [0.2, 0.8]) {
      // The patch behind and above each eye.
      context.beginPath();
      context.ellipse(150, v * 512, 52, 20, v < 0.5 ? 0.12 : -0.12, 0, Math.PI * 2);
      context.fill();
    }
    context.fillStyle = 'rgba(120,134,150,0.75)';
    for (const [y, flip] of [
      [0, 1],
      [512, -1],
    ] as const) {
      context.beginPath();
      context.moveTo(500, y);
      context.bezierCurveTo(540, y + flip * 80, 620, y + flip * 70, 640, y);
      context.fill();
    }
    for (let i = 0; i < 2600; i += 1) {
      context.fillStyle = random() < 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.12)';
      context.fillRect(random() * 1024, random() * 512, 2, 2);
    }
  });
  texture.flipY = false;
  return texture;
}

export function makeOrca(): OrcaModel {
  const root = new THREE.Group();
  const swim = { uSwim: { value: 0 } };
  const seen = { uSeen: { value: 0 } };

  const skin = (parameters: THREE.MeshPhysicalMaterialParameters) => {
    const material = new THREE.MeshPhysicalMaterial({ roughness: 0.3, metalness: 0, clearcoat: 0.8, clearcoatRoughness: 0.2, transparent: true, ...parameters });
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uSwim = swim.uSwim;
      shader.uniforms.uSeen = seen.uSeen;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vHeight;\nuniform float uSwim;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float along = clamp(${HEAD.toFixed(3)} - position.x / ${LENGTH.toFixed(3)}, 0.0, 1.2);
          float bend = smoothstep(0.28, 1.05, along);
          transformed.y += (0.008 + 0.28 * bend * bend) * sin(uSwim - along * 4.6);`,
        )
        .replace('#include <project_vertex>', '#include <project_vertex>\nvHeight = (modelMatrix * vec4(transformed, 1.0)).y;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSeen;\nvarying float vHeight;').replace(
        '#include <opaque_fragment>',
        `#include <opaque_fragment>
        float rim = pow(1.0 - saturate(abs(dot(normalize(vViewPosition), normal))), 2.4);
        gl_FragColor.rgb += vec3(0.2, 0.34, 0.55) * rim * 0.8;
        float under = smoothstep(0.1, -0.5, vHeight);
        gl_FragColor.a *= mix(1.0, mix(0.55, 1.0, uSeen), under);
        gl_FragColor.rgb *= mix(1.0, mix(0.7, 1.25, uSeen), under);`,
      );
    };
    material.customProgramCacheKey = () => 'orca';
    return material;
  };
  const map = hide();
  const hideSkin = skin({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.08 });
  const black = skin({ color: '#0c0f14', side: THREE.DoubleSide, emissive: '#0c1420', emissiveIntensity: 0.6 });
  const materials = [hideSkin, black];

  root.add(
    new THREE.Mesh(
      loft(72, 36, 0.002, 1, (s, angle) => [xAt(s), Math.cos(angle) * (Math.cos(angle) >= 0 ? profile(TOP, s) : profile(BELLY, s)) * LENGTH, Math.sin(angle) * profile(SIDE, s) * LENGTH]),
      hideSkin,
    ),
  );
  const dorsal = fin((f) => {
    f.moveTo(xAt(0.34), 0.56);
    f.bezierCurveTo(xAt(0.4), 1.15, xAt(0.45), 1.6, xAt(0.5), 1.78);
    f.bezierCurveTo(xAt(0.52), 1.3, xAt(0.5), 0.9, xAt(0.55), 0.52);
    f.lineTo(xAt(0.34), 0.56);
  }, 0.06);
  root.add(new THREE.Mesh(dorsal, black));
  for (const side of [-1, 1]) {
    const paddle = fin((f) => {
      f.moveTo(0, 0);
      f.bezierCurveTo(-0.1, -0.55, -0.42, -0.82, -0.66, -0.72);
      f.bezierCurveTo(-0.82, -0.52, -0.68, -0.2, -0.46, 0);
      f.lineTo(0, 0);
    }, 0.05);
    paddle.rotateX(-side * 0.9);
    paddle.translate(xAt(0.23), -0.34, side * 0.46);
    root.add(new THREE.Mesh(paddle, black));
  }
  // The flukes, spread flat.
  const fluke = fin((f) => {
    f.moveTo(0, 0.02);
    f.bezierCurveTo(-0.3, 0.2, -0.52, 0.62, -0.78, 0.82);
    f.bezierCurveTo(-0.74, 0.46, -0.64, 0.16, -0.56, 0);
    f.bezierCurveTo(-0.64, -0.16, -0.74, -0.46, -0.78, -0.82);
    f.bezierCurveTo(-0.52, -0.62, -0.3, -0.2, 0, -0.02);
    f.lineTo(0, 0.02);
  }, 0.04);
  fluke.rotateX(Math.PI / 2);
  fluke.translate(xAt(0.985), 0, 0);
  root.add(new THREE.Mesh(fluke, black));

  const jaw = new THREE.Group();
  jaw.position.set(xAt(0.17), -0.3, 0);
  const lower = mesh(new THREE.SphereGeometry(0.36, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), black, 0.34, 0, 0);
  lower.scale.set(1.45, 0.55, 0.85);
  const tongue = mesh(new THREE.SphereGeometry(0.2, 14, 8), skin({ color: '#b4555f', emissive: '#4a1a20', emissiveIntensity: 0.6 }), 0.32, -0.03, 0);
  tongue.scale.set(1.8, 0.22, 0.9);
  jaw.add(lower, tongue);
  const ivory = skin({ color: '#f1ecdd', emissive: '#f1ecdd', emissiveIntensity: 0.2 });
  materials.push(ivory, tongue.material as THREE.MeshPhysicalMaterial);
  for (let i = 0; i < 9; i += 1) {
    for (const side of [-1, 1]) jaw.add(mesh(new THREE.ConeGeometry(0.028, 0.09, 4), ivory, 0.12 + i * 0.07, 0.04, side * (0.24 - i * 0.012)));
  }
  root.add(jaw);
  root.traverse((part) => {
    part.renderOrder = 2;
    part.frustumCulled = false;
  });

  return {
    root,
    set(pose) {
      const orca = pose.weather.orca;
      root.visible = orca.alpha > 0.005;
      if (!root.visible) return;
      root.position.set(orca.x, orca.y + pose.sea.tide, 0.2);
      // Turned a touch towards us, and nose up or down.
      root.rotation.set(0, orca.yaw - 0.22 * Math.cos(orca.yaw), orca.pitch, 'YZX');
      jaw.rotation.z = -orca.jaw * 0.6;
      swim.uSwim.value = orca.swim;
      seen.uSeen.value = orca.lit;
      for (const material of materials) material.opacity = orca.alpha;
    },
  };
}
