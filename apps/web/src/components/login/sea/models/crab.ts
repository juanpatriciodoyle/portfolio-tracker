/**
 * The one crab of the sea bed: orange in the dark, its eyes on stalks, its legs going as it walks sideways and its claws
 * up when a light finds it. It faces us, and `yaw` turns it a little the way it goes. Its feet reach 0.1 m under its
 * place.
 */
import * as THREE from 'three';
import type { Pose } from '../../../../lib/sea/pose';
import { fading, selfLit } from './friends';
import { mesh } from './materials';

export interface CrabModel {
  root: THREE.Group;
  set(pose: Pose): void;
}

/** Drawn at this size; `FEET` is how far under its place they stand, in its own metres. */
const SCALE = 0.85;
const FEET = -0.1 / SCALE;
const UP = new THREE.Vector3(0, 1, 0);

/** A jointed piece stretched from one point to another. */
function span(part: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3, way: THREE.Vector3): void {
  part.position.addVectors(from, to).multiplyScalar(0.5);
  way.subVectors(to, from);
  part.scale.y = way.length();
  part.quaternion.setFromUnitVectors(UP, way.normalize());
}

export function makeCrab(): CrabModel {
  const skin = (color: string, share: number, roughness = 0.5) => selfLit(new THREE.MeshStandardMaterial({ color, roughness }), share, 0.45);
  const shell = skin('#e5673a', 0.75);
  const jointed = skin('#cd522b', 0.75);
  const pale = skin('#f6c198', 0.55);
  const black = skin('#0b0605', 0.2, 0.2);
  const white = skin('#ffffff', 0.9);
  // Its own faint glow, laid over the water so that it is made out even in the dark of the bed.
  const glow = new THREE.MeshBasicMaterial({ color: '#ff7a42', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.32 });
  const orb = new THREE.SphereGeometry(1, 20, 14);
  const lump = (material: THREE.Material, x: number, y: number, z: number, wide: number, tall: number, deep: number) => {
    const out = mesh(orb, material, x, y, z);
    out.scale.set(wide, tall, deep);
    return out;
  };
  const glimmer = (of: THREE.Mesh) => {
    const out = mesh(of.geometry, glow);
    out.name = 'glimmer';
    out.scale.setScalar(1.07);
    of.add(out);
  };
  const segment = (thin: number, thick: number) => mesh(new THREE.CylinderGeometry(thin, thick, 1, 8), jointed);

  const inner = new THREE.Group();
  inner.scale.setScalar(SCALE);
  const body = new THREE.Group();
  const carapace = lump(shell, 0, 0.045, 0, 0.2, 0.12, 0.15);
  glimmer(carapace);
  body.add(carapace, lump(pale, 0, 0, 0.01, 0.17, 0.06, 0.135), lump(black, 0, 0.033, 0.146, 0.045, 0.009, 0.01));
  for (const [x, y, z] of [
    [-0.085, 0.14, 0.03],
    [0.07, 0.148, -0.02],
    [0.005, 0.16, 0.04],
  ] as const) {
    body.add(lump(jointed, x, y, z, 0.026, 0.018, 0.024));
  }
  const way = new THREE.Vector3();
  for (const side of [-1, 1]) {
    const stalk = segment(0.013, 0.017);
    span(stalk, new THREE.Vector3(side * 0.055, 0.12, 0.1), new THREE.Vector3(side * 0.08, 0.22, 0.12), way);
    body.add(stalk, lump(black, side * 0.082, 0.232, 0.122, 0.033, 0.033, 0.033), lump(white, side * 0.09, 0.245, 0.152, 0.01, 0.01, 0.01));
  }

  // The claws: an arm of two pieces, a fat hand, a fixed finger and one that snaps.
  const finger = new THREE.ConeGeometry(0.028, 0.095, 10);
  const nipper = new THREE.ConeGeometry(0.022, 0.085, 10);
  const claws = [-1, 1].map((side) => {
    const upper = segment(0.028, 0.032);
    const fore = segment(0.034, 0.028);
    const hand = new THREE.Group();
    hand.name = 'claw';
    const palm = lump(shell, 0, 0.045, 0, 0.056, 0.078, 0.044);
    glimmer(palm);
    const fixed = mesh(finger, pale, side * 0.025, 0.138, 0);
    fixed.rotation.z = side * 0.3;
    const mover = new THREE.Group();
    mover.position.set(-side * 0.022, 0.102, 0);
    mover.add(mesh(nipper, pale, 0, 0.036, 0));
    hand.add(palm, fixed, mover);
    body.add(upper, fore, hand);
    return { side, upper, fore, hand, mover };
  });

  // The legs, four a side, drawn all together: the thighs, the shins, and the glow of each.
  const legs = [-1, 1].flatMap((side) => [0, 1, 2, 3].map((k) => ({ side, k })));
  const stick = new THREE.Object3D();
  // Materials of their own: one shared with a plain mesh would have its program looked up again at every draw.
  const legSkin = skin('#cd522b', 0.75);
  const legGlow = glow.clone();
  const sticks = (thin: number, thick: number) => {
    const out = new THREE.InstancedMesh(new THREE.CylinderGeometry(thin, thick, 1, 8), legSkin, legs.length);
    const lit = new THREE.InstancedMesh(new THREE.CylinderGeometry(thin * 1.12, thick * 1.12, 1, 8), legGlow, legs.length);
    lit.name = 'glimmer';
    lit.instanceMatrix = out.instanceMatrix;
    out.frustumCulled = lit.frustumCulled = false;
    inner.add(out, lit);
    return out;
  };
  const thighs = sticks(0.017, 0.024);
  const shins = sticks(0.004, 0.017);
  inner.add(body);

  const root = new THREE.Group();
  root.add(inner);
  root.traverse((part) => {
    if (part instanceof THREE.Mesh) part.renderOrder = part.name === 'glimmer' ? 6 : 2;
  });
  const fade = fading(root);

  const shoulder = new THREE.Vector3();
  const elbow = new THREE.Vector3();
  const grip = new THREE.Vector3();
  const resting = { elbow: new THREE.Vector3(0.28, 0.01, 0.13), grip: new THREE.Vector3(0.26, -0.015, 0.2) };
  const raised = { elbow: new THREE.Vector3(0.31, 0.14, 0.1), grip: new THREE.Vector3(0.24, 0.29, 0.13) };
  const hip = new THREE.Vector3();
  const knee = new THREE.Vector3();
  const foot = new THREE.Vector3();

  return {
    root,
    set(pose) {
      const at = pose.crab;
      root.visible = at.alpha > 0.01;
      if (!root.visible) return;
      fade(at.alpha);
      root.position.set(at.x, at.y, at.z);
      root.rotation.y = at.yaw;
      body.position.y = 0.007 * Math.abs(Math.sin(at.stride));
      const up = at.claws;
      for (const { side, upper, fore, hand, mover } of claws) {
        shoulder.set(side * 0.15, 0.045, 0.08);
        elbow.lerpVectors(resting.elbow, raised.elbow, up);
        grip.lerpVectors(resting.grip, raised.grip, up);
        elbow.x *= side;
        grip.x *= side;
        span(upper, shoulder, elbow, way);
        span(fore, elbow, grip, way);
        hand.position.copy(grip);
        // Resting, the fingers point in towards one another; raised, up.
        hand.rotation.z = side * THREE.MathUtils.lerp(1.75, 0.15, up);
        mover.rotation.z = side * (0.15 + up * (0.3 + 0.22 * Math.sin(pose.time * 8 + side)));
      }
      legs.forEach(({ side, k }, i) => {
        const phase = at.stride + k * 1.9 + (side > 0 ? Math.PI : 0);
        const lift = Math.max(0, Math.sin(phase));
        const swing = Math.cos(phase);
        hip.set(side * 0.13, 0.025, 0.07 - 0.05 * k);
        knee.set(side * (0.25 + 0.04 * k) + swing * 0.02, 0.12 - 0.012 * k + lift * 0.03, 0.08 - 0.06 * k);
        foot.set(side * (0.29 + 0.068 * k) + swing * 0.04, FEET + lift * 0.055, 0.1 - 0.065 * k);
        span(stick, hip, knee, way);
        stick.updateMatrix();
        thighs.setMatrixAt(i, stick.matrix);
        span(stick, knee, foot, way);
        stick.updateMatrix();
        shins.setMatrixAt(i, stick.matrix);
      });
      thighs.instanceMatrix.needsUpdate = shins.instanceMatrix.needsUpdate = true;
    },
  };
}
