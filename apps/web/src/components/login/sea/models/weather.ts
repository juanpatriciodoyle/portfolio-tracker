/** A hurricane's rain, slanting on the wind, and the slow snow over a frozen sea. Moved in the shader, never one by one. */
import * as THREE from 'three';
import type { Pose } from '../../../../lib/sea/pose';
import { dice } from './materials';

export interface FallModel {
  root: THREE.Group;
  set(pose: Pose, cameraX: number, ratio: number): void;
}

const RAIN = 1100;
const SNOW = 420;

export function makeFall(): FallModel {
  const random = dice(93);
  const root = new THREE.Group();

  const seeds = new Float32Array(RAIN * 6);
  const ends = new Float32Array(RAIN * 2);
  for (let i = 0; i < RAIN; i += 1) {
    const [a, b, c] = [random(), random(), random()];
    seeds.set([a, b, c, a, b, c], i * 6);
    ends.set([0, 1], i * 2);
  }
  const streaks = new THREE.BufferGeometry();
  streaks.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
  streaks.setAttribute('aEnd', new THREE.BufferAttribute(ends, 1));
  const shared = { uTime: { value: 0 }, uCamera: { value: 0 }, uAmount: { value: 0 }, uFloor: { value: 0 }, uRatio: { value: 1 } };
  const rain = new THREE.ShaderMaterial({
    uniforms: shared,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      uniform float uTime, uCamera;
      attribute float aEnd;
      varying float vEnd, vHeight;
      void main() {
        float x = mod(position.x * 46.0 - uTime * 3.5 - uCamera, 46.0) - 23.0 + uCamera;
        float y = mod(position.y * 15.0 - uTime * (13.0 + position.z * 4.0), 15.0) - 1.0;
        float z = position.z * 7.0 - 3.0;
        vec3 at = vec3(x, y, z) + aEnd * vec3(0.13, 0.55, 0.0);
        vEnd = aEnd;
        vHeight = at.y;
        gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
      }`,
    fragmentShader: `
      uniform float uAmount, uFloor;
      varying float vEnd, vHeight;
      void main() {
        if (vHeight < uFloor) discard;
        gl_FragColor = vec4(0.62, 0.72, 0.88, uAmount * 0.34 * (1.0 - vEnd * 0.6));
      }`,
  });
  const drops = new THREE.LineSegments(streaks, rain);
  drops.frustumCulled = false;
  drops.renderOrder = 10;

  const flakes = new Float32Array(SNOW * 3);
  for (let i = 0; i < SNOW * 3; i += 1) flakes[i] = random();
  const specks = new THREE.BufferGeometry();
  specks.setAttribute('position', new THREE.BufferAttribute(flakes, 3));
  const snowing = { uTime: shared.uTime, uCamera: shared.uCamera, uRatio: shared.uRatio, uAmount: { value: 0 } };
  const snow = new THREE.ShaderMaterial({
    uniforms: snowing,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      uniform float uTime, uCamera, uRatio;
      varying float vFar;
      void main() {
        float x = mod(position.x * 40.0 + sin(uTime * 0.5 + position.y * 20.0) * 0.6 - uCamera, 40.0) - 20.0 + uCamera;
        float y = mod(position.y * 12.0 - uTime * (0.45 + position.z * 0.4), 12.0);
        float z = position.z * 8.0 - 5.0;
        vFar = position.z;
        gl_Position = projectionMatrix * viewMatrix * vec4(x, y + 0.05, z, 1.0);
        gl_PointSize = (1.5 + position.z * 2.6) * uRatio;
      }`,
    fragmentShader: `
      uniform float uAmount;
      varying float vFar;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        gl_FragColor = vec4(0.86, 0.91, 1.0, smoothstep(0.5, 0.15, d) * uAmount * (0.35 + vFar * 0.4));
      }`,
  });
  const fall = new THREE.Points(specks, snow);
  fall.frustumCulled = false;
  fall.renderOrder = 10;
  root.add(drops, fall);

  return {
    root,
    set(pose, cameraX, ratio) {
      shared.uTime.value = pose.time % 600;
      shared.uCamera.value = cameraX;
      shared.uRatio.value = ratio;
      shared.uAmount.value = pose.weather.rain;
      shared.uFloor.value = pose.sea.tide;
      snowing.uAmount.value = pose.weather.cold * 0.8;
      drops.visible = pose.weather.rain > 0.01;
      fall.visible = pose.weather.cold > 0.01;
    },
  };
}
