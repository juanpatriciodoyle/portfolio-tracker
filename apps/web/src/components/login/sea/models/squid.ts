/**
 * The giant squid: a long pointed mantle with its arrowhead fins reaching away into the deep, a great amber eye that
 * opens, arms and tentacles trailing from the head, and the three arms that rise beside the boat and slap down on it.
 * The water covers it, dark, until a light opens it; only the eye glows faintly through. Arms are one tube each, bent in
 * the shader.
 */
import * as THREE from 'three';
import type { Pose } from '../../../../lib/sea/pose';
import { NOISE } from '../sky';
import { dice, glowSprite, mesh } from './materials';

export interface SquidModel {
  root: THREE.Group;
  set(pose: Pose): void;
}

/** Wet skin: mottled rust and wine, moonlight from above, a cold rim, and warm where a light falls. */
const FLESH = `
  uniform float uLit, uAlpha;
  varying vec3 vNormal, vView, vSkin;
  ${NOISE}
  vec3 flesh(vec3 at, vec3 n, float facing) {
    float moon = max(dot(n, normalize(vec3(0.35, 0.75, 0.55))), 0.0);
    float mottle = noise(at.xy * 7.0 + at.z * 3.0) * 0.55 + noise(at.xy * 19.0 - at.z * 11.0) * 0.45;
    float freckle = smoothstep(0.62, 0.8, noise(at.xy * 34.0 + at.z * 17.0));
    vec3 col = mix(vec3(0.11, 0.022, 0.03), vec3(0.34, 0.085, 0.072), smoothstep(0.2, 0.8, mottle));
    col = mix(col, vec3(0.45, 0.2, 0.14), freckle * 0.45);
    col *= 0.45 + moon * 0.9;
    col += vec3(0.16, 0.26, 0.42) * pow(1.0 - facing, 2.6) * 0.75;
    col += vec3(1.0, 0.74, 0.48) * uLit * (0.04 + 0.2 * pow(facing, 3.0));
    return col;
  }
`;

function skin(uniforms: { uLit: { value: number }; uAlpha: { value: number } }): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec3 vNormal, vView, vSkin;
      void main() {
        vSkin = position;
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        vView = -view.xyz;
        vNormal = normalMatrix * normal;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      ${FLESH}
      void main() {
        vec3 n = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
        gl_FragColor = vec4(flesh(vSkin, n, abs(dot(n, normalize(vView)))), uAlpha);
      }`,
  });
}

/** A tube bent as it is told: from its foot up `uLength`, curling `uBend` towards `uSide`, its tip hooked, swaying. */
function arm(thick: number, club: number) {
  const uniforms = { uLength: { value: 1 }, uBend: { value: 0 }, uSide: { value: 1 }, uTime: { value: 0 }, uLit: { value: 0 }, uAlpha: { value: 1 }, uPhase: { value: 0 } };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    vertexShader: `
      uniform float uLength, uBend, uSide, uTime, uPhase;
      varying vec3 vNormal, vView, vSkin;
      vec3 spine(float t) {
        float curl = uBend * pow(t, 2.2);
        float wave = sin(uTime * 2.1 - t * 6.0 + uPhase);
        float hook = smoothstep(0.72, 1.0, t);
        float x = -uSide * (curl * 2.1 + hook * hook * 0.45) + wave * 0.26 * t;
        float y = t * uLength - max(curl, 0.0) * t * t * 1.3 - hook * hook * 0.3;
        float z = sin(uTime * 1.6 + t * 4.0 + uPhase * 2.0) * 0.18 * t;
        return vec3(x, y, z);
      }
      void main() {
        float t = position.y + 0.5;
        vec3 here = spine(t);
        vec3 along = normalize(spine(min(1.0, t + 0.02)) - spine(max(0.0, t - 0.02)));
        vec3 across = normalize(cross(along, vec3(0.0, 0.0, 1.0)));
        vec3 out_ = normalize(cross(across, along));
        // Thick at the foot, thinning, with a paddle at the tip.
        float wide = ${thick.toFixed(3)} * (1.0 - t * 0.82) + ${club.toFixed(3)} * exp(-pow((t - 0.86) * 11.0, 2.0));
        vec3 rim = across * position.x + out_ * position.z;
        vec4 view = modelViewMatrix * vec4(here + rim * wide, 1.0);
        vView = -view.xyz;
        vNormal = normalMatrix * rim;
        vSkin = vec3(atan(position.z, position.x), t * uLength, uPhase);
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      uniform float uSide;
      ${FLESH}
      void main() {
        vec3 n = normalize(vNormal);
        float facing = abs(dot(n, normalize(vView)));
        vec3 col = flesh(vec3(vSkin.x * 0.12, vSkin.y * 0.5, vSkin.z), n, facing);
        // Two rows of suckers down the side that takes hold.
        float inner = smoothstep(0.45, 0.9, cos(vSkin.x - (uSide > 0.0 ? 3.14159 : 0.0)));
        vec2 cell = vec2(fract(vSkin.y * 6.5) - 0.5, fract(vSkin.x * 1.9) - 0.5);
        float sucker = smoothstep(0.36, 0.22, length(cell)) - smoothstep(0.16, 0.06, length(cell)) * 0.7;
        col = mix(col, vec3(0.62, 0.42, 0.36) * (0.5 + 0.6 * facing), inner * clamp(sucker, 0.0, 1.0));
        gl_FragColor = vec4(col, uAlpha);
      }`,
  });
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 14, 52, true), material);
  tube.frustumCulled = false;
  tube.renderOrder = 2;
  return { tube, uniforms };
}

export function makeSquid(halo: THREE.Texture): SquidModel {
  const root = new THREE.Group();
  const body = new THREE.Group();
  const random = dice(89);
  const shared = { uLit: { value: 0 }, uAlpha: { value: 1 } };
  const hide = skin(shared);

  // The mantle, long and pointed, reaching off and away, with the fins like an arrowhead at its end.
  const mantle = new THREE.Group();
  mantle.add(
    mesh(
      new THREE.LatheGeometry(
        [
          [0.01, -3.5],
          [0.12, -3.1],
          [0.3, -2.5],
          [0.46, -1.7],
          [0.55, -0.9],
          [0.54, -0.25],
          [0.45, 0.2],
          [0.36, 0.45],
        ].map(([r, y]) => new THREE.Vector2(r, y)),
        30,
      ),
      hide,
    ),
  );
  for (const side of [-1, 1]) {
    const blade = new THREE.Shape();
    blade.moveTo(0, -2.1);
    blade.quadraticCurveTo(side * 0.55, -2.45, side * 0.82, -2.9);
    blade.quadraticCurveTo(side * 0.4, -3.05, 0, -3.38);
    mantle.add(mesh(new THREE.ExtrudeGeometry(blade, { depth: 0.06, bevelEnabled: false }), hide, 0, 0, -0.03));
  }
  mantle.position.set(0.25, 0.3, -0.2);
  mantle.rotation.set(0, 0.32, 1.36);
  const head = mesh(new THREE.SphereGeometry(0.47, 26, 18), hide, -0.05, 0.42, -0.08);
  head.scale.set(1.15, 0.92, 0.85);
  body.add(mantle, head);

  // The eye: dark amber, a ring of gold and a great black pupil, in a socket with lids of its own skin.
  const flat = (color: string) => new THREE.MeshBasicMaterial({ color, transparent: true });
  const amber = flat('#3d1a06');
  const gold = flat('#d9961c');
  const black = flat('#020203');
  const white = flat('#fff6dc');
  const eye = new THREE.Group();
  eye.position.set(-0.12, 0.6, 0.36);
  const iris = mesh(new THREE.RingGeometry(0.11, 0.19, 32), gold, 0, 0, 0.012);
  const pupil = mesh(new THREE.CircleGeometry(0.112, 28), black, 0, 0, 0.016);
  eye.add(mesh(new THREE.CircleGeometry(0.25, 32), amber), iris, pupil, mesh(new THREE.CircleGeometry(0.026, 10), white, 0.06, 0.07, 0.022), mesh(new THREE.TorusGeometry(0.265, 0.055, 10, 32), hide, 0, 0, 0.01));
  body.add(eye);
  const lids = [1, -1].map((way) => {
    const lid = mesh(new THREE.SphereGeometry(0.262, 22, 10, 0, Math.PI * 2, way > 0 ? 0 : Math.PI / 2, Math.PI / 2), hide);
    lid.scale.z = 0.3;
    lid.position.copy(eye.position);
    lid.position.z += 0.02;
    body.add(lid);
    return { lid, way };
  });
  // It glows through the dark water: the first that is seen of it.
  const ember = glowSprite(halo, '#ffb43c', 1.1);
  ember.renderOrder = 7;
  ember.position.set(-0.12, 0.6, 0.45);
  body.add(ember);

  // Eight arms in a crown from the head, and the two long tentacles with paddles at their ends.
  const crown = [2.05, 2.45, 2.85, 3.2, 3.55, 3.95, 4.35, 4.75].map((angle, index) => ({ angle, long: 1.4 + random() * 0.9, one: arm(0.12, 0.012), index }));
  const tentacles = [3.05, 3.75].map((angle, index) => ({ angle, long: 3.1 + index * 0.5, one: arm(0.055, 0.085), index: index + 8 }));
  const trailing = [...crown, ...tentacles];
  for (const { angle, long, one, index } of trailing) {
    one.tube.position.set(-0.42 + Math.cos(angle) * 0.16, 0.42 + Math.sin(angle) * 0.16, -0.18 + random() * 0.3);
    one.tube.rotation.z = angle - Math.PI / 2;
    one.uniforms.uLength.value = long;
    one.uniforms.uSide.value = angle > Math.PI ? 1 : -1;
    one.uniforms.uPhase.value = index * 1.7;
    body.add(one.tube);
  }
  root.add(body);
  const reaching = [0, 1, 2].map((index) => {
    const one = arm(0.27, 0.07);
    one.uniforms.uPhase.value = index * 2.2;
    root.add(one.tube);
    return one;
  });
  // Under the water's surface, which covers it: order on the meshes only, or the groups would draw over the water.
  body.traverse((part) => {
    if (part instanceof THREE.Mesh) part.renderOrder = 2;
  });

  return {
    root,
    set(pose) {
      const squid = pose.weather.squid;
      const tide = pose.sea.tide;
      body.visible = squid.alpha > 0.005;
      body.position.set(squid.x, tide - 3.55 + Math.sin(pose.time * 1.1) * 0.12, -0.2);
      shared.uAlpha.value = squid.alpha;
      shared.uLit.value = squid.lit;
      for (const material of [amber, gold, black, white]) material.opacity = squid.alpha;
      // Shut, the lids meet over the eye; opening, they draw back into the head.
      for (const { lid, way } of lids) {
        lid.rotation.x = -way * squid.open * 1.45;
        lid.scale.y = 1 - squid.open * 0.55;
        lid.position.y = 0.6 + way * squid.open * 0.2;
      }
      pupil.scale.set(1 - squid.lit * 0.5, 1, 1);
      (ember.material as THREE.SpriteMaterial).opacity = squid.alpha * squid.open * (0.3 + 0.2 * squid.lit);
      for (const { one, index } of trailing) {
        one.uniforms.uTime.value = pose.time;
        one.uniforms.uAlpha.value = squid.alpha;
        one.uniforms.uLit.value = squid.lit * 0.5;
        one.uniforms.uBend.value = 0.14 + 0.16 * Math.sin(pose.time * 0.8 + index * 1.3);
      }
      reaching.forEach((one, index) => {
        const seen = squid.arms[index]!;
        one.tube.visible = seen.alpha > 0.005;
        one.tube.position.set(seen.x, tide - 2.9, 0.15);
        one.uniforms.uTime.value = pose.time;
        one.uniforms.uAlpha.value = seen.alpha;
        one.uniforms.uLit.value = seen.lit;
        one.uniforms.uSide.value = seen.offset;
        one.uniforms.uLength.value = 0.4 + seen.rise * 4.6;
        one.uniforms.uBend.value = seen.bend;
      });
    },
  };
}
