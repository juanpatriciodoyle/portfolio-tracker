/**
 * The people, each one piece of clay with a face. Each joint of a model follows the joint of the same name in the rig;
 * nothing here moves by itself.
 */
import * as THREE from 'three';
import type { FigurePose } from '../../../../lib/sea/pose';
import { BUILDS, headTurn, hipHeight, type Kind } from '../../../../lib/sea/rig';
import { clayGeometry, paintedClay, sculpted } from './clay';
import { BONES, HEAD_SCALE, KIND_OF, type Bone, type Clay, type ClayPart, type Sculpted } from './clayShape';
import { makeFace, type Features } from './face';
import { mesh, standard, type Palette } from './materials';

export type { Kind };
export { hipHeight };

export interface PersonModel {
  root: THREE.Group;
  hands: { left: THREE.Group; right: THREE.Group };
  chest: THREE.Object3D;
  /** Where a hat goes: its own metres, the crown `headSize` above. */
  head: THREE.Object3D;
  headSize: number;
  /** The shins, their ankles `shin` down: for boots, fins and skis. */
  shins: { left: THREE.Object3D; right: THREE.Object3D };
  shin: number;
  /** The father's alone: the red on his shirt and the cloth round his arm. */
  wound?: { stain: THREE.Mesh; cloth: THREE.Mesh };
  set(pose: FigurePose): void;
}

/** The joints that a pose turns. */
interface Skeleton {
  root: THREE.Object3D;
  hips: THREE.Object3D;
  spine: THREE.Object3D;
  neck: THREE.Object3D;
  left: { joint: THREE.Object3D; knee: THREE.Object3D };
  right: { joint: THREE.Object3D; knee: THREE.Object3D };
  armL: { joint: THREE.Object3D; elbow: THREE.Object3D };
  armR: { joint: THREE.Object3D; elbow: THREE.Object3D };
}

/**
 * Turns every joint as the pose says. The head stays level: it takes back the body's lean (only part of a deep bend) and
 * the boat's tilt, and then turns `cheat` radians towards us.
 */
function posture(kind: Kind) {
  const upright = new THREE.Vector3(0, 0, 1);
  const spin = new THREE.Vector3(0, 1, 0);
  const axis = new THREE.Vector3();
  const turned = new THREE.Quaternion();
  const hipY = hipHeight(kind);
  return ({ root, hips, spine, neck, left, right, armL, armR }: Skeleton, pose: FigurePose, cheat: number) => {
    root.position.set(pose.x, pose.y, pose.z);
    root.rotation.set(0, pose.yaw, pose.roll, 'ZYX');
    hips.position.y = hipY - pose.drop;
    // Leaning forward takes the top towards +x, which is a negative turn about z.
    spine.rotation.z = -pose.lean;
    neck.quaternion.setFromAxisAngle(upright, THREE.MathUtils.clamp(pose.lean, -0.45, 0.45));
    neck.quaternion.multiply(turned.setFromAxisAngle(axis.set(-Math.sin(pose.yaw), 0, Math.cos(pose.yaw)), -pose.roll));
    neck.quaternion.multiply(turned.setFromAxisAngle(upright, -pose.nod));
    neck.quaternion.multiply(turned.setFromAxisAngle(spin, cheat));
    left.joint.rotation.z = pose.legL;
    left.knee.rotation.z = pose.kneeL;
    right.joint.rotation.z = pose.legR;
    right.knee.rotation.z = pose.kneeR;
    armL.joint.rotation.z = pose.armL + pose.lean;
    armL.elbow.rotation.z = pose.elbowL;
    armR.joint.rotation.z = pose.armR + pose.lean;
    armR.elbow.rotation.z = pose.elbowR;
  };
}

/** Where the jaws closed: his right forearm, and a stain on his shirt where he held it. */
function wounds(palette: Palette, elbow: THREE.Object3D, spine: THREE.Object3D, side: number): NonNullable<PersonModel['wound']> {
  const b = BUILDS.father;
  const red = standard(palette.blood, { roughness: 0.5, emissive: palette.blood, emissiveIntensity: 0.35, transparent: true, opacity: 0 });
  const stain = mesh(new THREE.CylinderGeometry(0.047, 0.04, 0.17, 14), red, 0, -b.fore * 0.55, 0);
  elbow.add(stain);
  const smear = mesh(new THREE.SphereGeometry(0.09, 14, 12), red, 0.012, b.torso * 0.6, side * b.girth);
  smear.scale.set(0.7, 1, 0.1);
  spine.add(smear);
  const bandage = mesh(new THREE.CylinderGeometry(0.052, 0.046, 0.11, 14), standard('#e6ddc9', { emissive: '#e6ddc9', emissiveIntensity: 0.12 }), 0, -b.fore * 0.58, 0);
  bandage.scale.setScalar(0);
  elbow.add(bandage);
  return { stain, cloth: bandage };
}

/** A skirt trails behind as she moves and opens with her stride; sitting, the cloth lies along the thighs. */
function drape(skirt: THREE.Object3D, pose: FigurePose): void {
  const sat = Math.max(0, (pose.legL + pose.legR) / 2);
  skirt.rotation.z = pose.skirt + sat * 0.62;
  // Spinning, it flies out all round, and lifts a little.
  const flown = 1 + 0.36 * pose.flare;
  skirt.scale.set((1 + Math.min(0.4, Math.abs(pose.legL - pose.legR) * 0.34)) * flown, 1 - Math.min(0.3, sat * 0.18) - 0.1 * pose.flare, flown);
}

/** What tells them apart: the colour of each kind of clay, and their features. `clothes` is what each wears on top. */
function complexion(who: Sculpted, palette: Palette, clothes: THREE.Color): { colors: Record<Clay, THREE.Color>; features: Features } {
  const colors = (skin: THREE.Color, others: Partial<Record<Clay, THREE.Color>>): Record<Clay, THREE.Color> => ({
    skin,
    shirt: clothes,
    shorts: palette.olive,
    shoe: palette.shoe,
    hair: palette.hairGirl,
    roots: palette.ash,
    beard: palette.white,
    ribbon: palette.ribbon,
    trim: palette.gold,
    ...others,
  });
  if (who === 'father') {
    return {
      colors: colors(palette.fair, { hair: palette.flax, trim: palette.mark }),
      features: { skin: palette.fair, brow: palette.ash, lips: '#9c584b', iris: '#7b9aac', arch: 0.045, thick: 0.078, tall: 1, proud: 0.2 },
    };
  }
  if (who === 'mother') {
    return {
      colors: colors(palette.honey, { hair: palette.ebony }),
      features: { skin: palette.honey, brow: palette.ebony, lips: '#a9453f', iris: '#3d2213', arch: 0.085, thick: 0.058, tall: 0.88, proud: 0.75 },
    };
  }
  if (who === 'twin') {
    // Between her father and her mother, with her ties a lighter shade of her frock.
    const skin = palette.fair.clone().lerp(palette.honey, 0.55);
    return {
      colors: colors(skin, { trim: clothes.clone().offsetHSL(0, 0, 0.2) }),
      features: { skin, brow: palette.hairGirl, lips: '#b0554c', iris: '#4a2a14', arch: 0.07, thick: 0.045, tall: 1.12, proud: 0.45 },
    };
  }
  return {
    colors: colors(palette.tanned, { shorts: palette.navy, roots: palette.grey }),
    features: { skin: palette.tanned, brow: palette.white, lips: '#8c4a40', iris: '#43606b', arch: 0.03, thick: 0.11, tall: 0.8, proud: 0.5 },
  };
}

/** One skin of clay over the joints, a sculpted head with its hair, and a face. */
export function makePerson(who: Sculpted, palette: Palette, clothes: THREE.Color): PersonModel {
  const kind: Kind = KIND_OF[who];
  const b = BUILDS[kind];
  const g = b.girth;
  const head = b.head * HEAD_SCALE[who];
  const { colors, features } = complexion(who, palette, clothes);
  const data = sculpted(who);
  const material = paintedClay();

  const bones = Object.fromEntries(BONES.map((name) => [name, new THREE.Bone()])) as Record<Bone, THREE.Bone>;
  const join = (child: Bone, parent: THREE.Object3D, y: number, z = 0) => {
    bones[child].position.set(0, y, z);
    parent.add(bones[child]);
  };
  const root = new THREE.Group();
  join('hips', root, hipHeight(kind));
  join('spine', bones.hips, 0.05 * g);
  join('neck', bones.spine, b.torso + 0.05 * g);
  for (const [leg, knee, side] of [['legL', 'kneeL', -1], ['legR', 'kneeR', 1]] as const) {
    join(leg, bones.hips, 0, side * b.hip);
    join(knee, bones[leg], -b.thigh);
  }
  for (const [arm, elbow, side] of [['armL', 'elbowL', -1], ['armR', 'elbowR', 1]] as const) {
    join(arm, bones.spine, b.torso * 0.85, side * b.shoulder);
    join(elbow, bones[arm], -b.upper);
  }
  const hands = { left: new THREE.Group(), right: new THREE.Group() };
  hands.left.position.y = hands.right.position.y = -b.fore - 0.035 * g;
  bones.elbowL.add(hands.left);
  bones.elbowR.add(hands.right);

  const part = (name: ClayPart['name']) => data.parts.find((each) => each.name === name);
  const piece = (from: ClayPart) => new THREE.Mesh(clayGeometry(from, colors), material);
  const tail = new THREE.Group();
  tail.position.set(-head * 0.62, head * 1.25, 0);
  const face = makeFace(head, data.front, features);
  bones.neck.add(piece(part('head')!), piece(part('hair')!), tail, face.root);
  tail.add(piece(part('tail')!));
  // A long skirt hangs from the waist and swings, rigid: skin would stretch it between the legs.
  const cloth = part('skirt');
  const skirt = cloth ? new THREE.Group() : null;
  if (cloth && skirt) {
    skirt.position.y = 0.11 * g;
    skirt.add(piece(cloth));
    bones.hips.add(skirt);
  }

  // Bound with the limbs held out, as they were sculpted, and then let fall.
  const spread: [Bone, number][] = [['armL', data.bind.arm], ['armR', -data.bind.arm], ['legL', data.bind.leg], ['legR', -data.bind.leg]];
  for (const [name, angle] of spread) bones[name].rotation.x = angle;
  root.updateMatrixWorld(true);
  const body = new THREE.SkinnedMesh(clayGeometry(part('body')!, colors), material);
  // Its bounds are those of the pose it was bound in, which it rarely keeps.
  body.frustumCulled = false;
  root.add(body);
  body.bind(new THREE.Skeleton(BONES.map((name) => bones[name])), new THREE.Matrix4());
  for (const [name] of spread) bones[name].rotation.x = 0;

  const skeleton: Skeleton = {
    root,
    hips: bones.hips,
    spine: bones.spine,
    neck: bones.neck,
    left: { joint: bones.legL, knee: bones.kneeL },
    right: { joint: bones.legR, knee: bones.kneeR },
    armL: { joint: bones.armL, elbow: bones.elbowL },
    armR: { joint: bones.armR, elbow: bones.elbowR },
  };
  const move = posture(kind);

  return {
    root,
    hands,
    chest: bones.spine,
    head: bones.neck,
    headSize: head,
    shins: { left: bones.kneeL, right: bones.kneeR },
    shin: b.shin,
    wound: who === 'father' ? wounds(palette, bones.elbowR, bones.spine, 0.18) : undefined,
    set(pose) {
      move(skeleton, pose, headTurn(pose.yaw));
      // Long hair is heavy: it swings less than a short tuft.
      tail.rotation.z = (pose.hair + pose.nod * 0.3) * (who === 'mother' ? 0.55 : 1);
      if (skirt) drape(skirt, pose);
      face.set(pose);
    },
  };
}
