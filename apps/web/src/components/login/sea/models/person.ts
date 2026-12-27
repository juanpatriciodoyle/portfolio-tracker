/**
 * The people. Those in `SCULPTED` are one piece of clay each, with a face; the rest are still turned shapes. Each joint
 * of a model follows the joint of the same name in the rig; nothing here moves by itself.
 */
import * as THREE from 'three';
import type { FigurePose } from '../../../../lib/sea/pose';
import { BUILDS, headTurn, hipHeight, type Kind } from '../../../../lib/sea/rig';
import { clayGeometry, paintedClay, sculpted } from './clay';
import { BONES, HEAD_SCALE, SCULPTED, type Bone, type Clay, type ClayPart, type Sculpted } from './clayShape';
import { makeFace } from './face';
import { limb, mesh, standard, type Palette } from './materials';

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

/** A body of turned profile, flatter from front to back than from side to side. */
function trunk(profile: [number, number][], material: THREE.Material, deep = 0.74, wide = 1.12): THREE.Mesh {
  const geometry = new THREE.LatheGeometry(
    profile.map(([radius, height]) => new THREE.Vector2(radius, height)),
    18,
  );
  geometry.scale(deep, 1, wide);
  return mesh(geometry, material);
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

const isSculpted = (kind: Kind): kind is Sculpted => (SCULPTED as readonly Kind[]).includes(kind);

export function makePerson(kind: Kind, palette: Palette, clothes: THREE.Color): PersonModel {
  return isSculpted(kind) ? makeClayPerson(kind, palette, clothes) : makeShapedPerson(kind, palette, clothes);
}

/** One skin of clay over the joints, a sculpted head with its hair, and a face. */
function makeClayPerson(kind: Sculpted, palette: Palette, clothes: THREE.Color): PersonModel {
  const b = BUILDS[kind];
  const g = b.girth;
  const head = b.head * HEAD_SCALE[kind];
  // He is the fair one of the family.
  const skin = kind === 'father' ? palette.fair : palette.skin;
  const hair = kind === 'father' ? palette.flax : palette.hair;
  const colors: Record<Clay, THREE.Color> = { skin, shirt: clothes, shorts: palette.shorts, shoe: palette.shoe, hair };
  const data = sculpted(kind);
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

  const part = (name: ClayPart['name']) => data.parts.find((each) => each.name === name)!;
  const tail = new THREE.Group();
  tail.position.set(-head * 0.62, head * 1.25, 0);
  const face = makeFace(head, data.front, skin, hair);
  bones.neck.add(new THREE.Mesh(clayGeometry(part('head'), colors), material), new THREE.Mesh(clayGeometry(part('hair'), colors), material), tail, face.root);
  tail.add(new THREE.Mesh(clayGeometry(part('tail'), colors), material));

  // Bound with the limbs held out, as they were sculpted, and then let fall.
  const spread: [Bone, number][] = [['armL', data.bind.arm], ['armR', -data.bind.arm], ['legL', data.bind.leg], ['legR', -data.bind.leg]];
  for (const [name, angle] of spread) bones[name].rotation.x = angle;
  root.updateMatrixWorld(true);
  const body = new THREE.SkinnedMesh(clayGeometry(part('body'), colors), material);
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
    wound: kind === 'father' ? wounds(palette, bones.elbowR, bones.spine, 0.18) : undefined,
    set(pose) {
      move(skeleton, pose, headTurn(pose.yaw));
      tail.rotation.z = pose.hair + pose.nod * 0.3;
      face.set(pose);
    },
  };
}

export function makeShapedPerson(kind: Kind, palette: Palette, clothes: THREE.Color): PersonModel {
  const b = BUILDS[kind];
  const g = b.girth;
  const lift = { emissiveIntensity: 0.11 };
  const tone = (color: THREE.Color, roughness = 0.85) => standard(color, { roughness, emissive: color, ...lift });
  const skin = tone(palette.skin, 0.7);
  const cloth = tone(clothes);
  const lower = kind === 'father' ? tone(palette.shorts) : cloth;
  const hairColor = tone(kind === 'twin' ? palette.hairGirl : kind === 'father' ? palette.blond : palette.hair, 0.62);
  const shoe = tone(palette.shoe, 0.6);

  const root = new THREE.Group();
  const hips = new THREE.Group();
  root.add(hips);

  // Pelvis.
  hips.add(trunk([[0.001, -0.09 * g], [0.11 * g, -0.06 * g], [0.135 * g, 0.02], [0.125 * g, 0.1 * g], [0.001, 0.12 * g]], lower, 0.8, 1.08));

  const leg = (side: -1 | 1) => {
    const joint = new THREE.Group();
    joint.position.z = side * b.hip;
    joint.add(mesh(limb(0.085 * g, 0.056 * g, b.thigh), skin));
    if (kind === 'father') joint.add(mesh(limb(0.094 * g, 0.074 * g, b.thigh * 0.68), lower));
    const knee = new THREE.Group();
    knee.position.y = -b.thigh;
    knee.add(mesh(limb(0.058 * g, 0.036 * g, b.shin), skin));
    const foot = mesh(new THREE.CapsuleGeometry(0.047 * g, 0.12 * g, 3, 8), shoe, 0.045 * g, -b.shin - 0.022 * g, 0);
    foot.rotation.z = Math.PI / 2;
    knee.add(foot);
    joint.add(knee);
    hips.add(joint);
    return { joint, knee };
  };
  const left = leg(-1);
  const right = leg(1);

  const spine = new THREE.Group();
  spine.position.y = 0.05 * g;
  hips.add(spine);
  const t = b.torso;
  spine.add(trunk([[0.001, 0], [0.122 * g, 0.02], [0.118 * g, t * 0.24], [0.152 * g, t * 0.62], [0.162 * g, t * 0.82], [0.12 * g, t * 0.95], [0.05 * g, t], [0.001, t]], cloth));
  spine.add(mesh(limb(0.042 * g, 0.045 * g, 0.08 * g), skin, 0, t + 0.07 * g, 0));

  const neck = new THREE.Group();
  neck.position.y = t + 0.05 * g;
  spine.add(neck);
  const h = b.head;
  const head = mesh(new THREE.SphereGeometry(h, 22, 18), skin, 0.008, h * 1.02, 0);
  head.scale.set(0.98, 1.14, 0.92);
  neck.add(head);
  // Ears, so a head reads as a head without a face.
  for (const side of [-1, 1]) neck.add(mesh(new THREE.SphereGeometry(h * 0.2, 8, 8), skin, -h * 0.08, h * 0.98, side * h * 0.9));

  // Hair: a cap over the crown and the back of the head. The girls' sits level, with their nape covered below it.
  const cap = mesh(new THREE.SphereGeometry(h * 1.08, 22, 16, 0, Math.PI * 2, 0, Math.PI * (kind === 'twin' ? 0.45 : 0.56)), hairColor, -0.006, h * 1.07, 0);
  cap.scale.set(1.02, 1.12, 0.99);
  cap.rotation.z = kind === 'twin' ? 0.08 : 0.42;
  neck.add(cap);
  const tail = new THREE.Group();
  tail.position.set(-h * 0.62, h * 1.25, 0);
  neck.add(tail);
  if (kind === 'father') {
    const back = mesh(new THREE.SphereGeometry(h * 0.82, 16, 12), hairColor, h * 0.14, -h * 0.12, 0);
    back.scale.set(0.82, 1, 1.02);
    tail.add(back);
  }
  if (kind === 'twin') {
    for (const side of [-1, 1]) {
      neck.add(mesh(new THREE.SphereGeometry(h * 0.42, 14, 12), hairColor, -h * 0.34, h * 1.95, side * h * 0.66));
      const tie = mesh(new THREE.TorusGeometry(h * 0.26, h * 0.07, 6, 16), tone(clothes), -h * 0.3, h * 1.77, side * h * 0.58);
      tie.rotation.x = Math.PI / 2;
      neck.add(tie);
    }
    const nape = mesh(new THREE.SphereGeometry(h * 0.78, 16, 12), hairColor, h * 0.12, -h * 0.18, 0);
    nape.scale.set(0.8, 0.95, 1.02);
    tail.add(nape);
  }
  if (kind === 'mother') {
    // Long locks down the back, which trail behind her.
    const crown = mesh(new THREE.SphereGeometry(h * 0.92, 18, 14), hairColor, h * 0.1, -h * 0.2, 0);
    crown.scale.set(0.85, 1.1, 1.08);
    tail.add(crown);
    for (const [x, z, long] of [
      [-0.01, 0, 0.42],
      [0.02, 0.06, 0.36],
      [0.02, -0.06, 0.36],
      [0.05, 0.095, 0.28],
      [-0.035, 0.03, 0.34],
    ] as const) {
      const lock = mesh(limb(0.052, 0.012, long, 8), hairColor, x, -h * 0.3, z);
      lock.rotation.z = -0.08;
      tail.add(lock);
    }
  }

  // Skirts hang from the waist and swing.
  let skirt: THREE.Group | null = null;
  if (kind !== 'father') {
    skirt = new THREE.Group();
    skirt.position.y = 0.11 * g;
    const long = kind === 'mother' ? 0.66 : 0.24;
    const flare = kind === 'mother' ? 0.29 : 0.165;
    const cut = new THREE.LatheGeometry(
      [new THREE.Vector2(flare, -long), new THREE.Vector2(flare * 0.86, -long * 0.62), new THREE.Vector2(0.135 * g, -long * 0.18), new THREE.Vector2(0.118 * g, 0.03)],
      22,
    );
    cut.scale(0.86, 1, 1.05);
    const fabric = tone(clothes);
    fabric.side = THREE.DoubleSide;
    skirt.add(mesh(cut, fabric));
    if (kind === 'mother') {
      const apron = new THREE.LatheGeometry(
        [new THREE.Vector2(flare * 0.92, -long * 0.82), new THREE.Vector2(0.175, -long * 0.3), new THREE.Vector2(0.128, 0.02)],
        14,
        Math.PI * 0.18,
        Math.PI * 0.64,
      );
      apron.scale(0.9, 1, 1.07);
      const linen = tone(palette.apron);
      linen.side = THREE.DoubleSide;
      skirt.add(mesh(apron, linen, 0.008, 0, 0));
    }
    hips.add(skirt);
  }

  const arm = (side: -1 | 1) => {
    const joint = new THREE.Group();
    joint.position.set(0, t * 0.85, side * b.shoulder);
    joint.add(mesh(limb(0.056 * g, 0.037 * g, b.upper), skin));
    // Short sleeves for him and the girls, to the elbow for her.
    const sleeve = kind === 'mother' ? 0.92 : 0.56;
    joint.add(mesh(limb(0.064 * g, 0.05 * g, b.upper * sleeve), cloth));
    const elbow = new THREE.Group();
    elbow.position.y = -b.upper;
    elbow.add(mesh(limb(0.04 * g, 0.028 * g, b.fore), skin));
    const hand = new THREE.Group();
    hand.position.y = -b.fore - 0.035 * g;
    const palm = mesh(new THREE.SphereGeometry(0.043 * g, 10, 8), skin);
    palm.scale.set(0.8, 1.25, 0.62);
    hand.add(palm);
    elbow.add(hand);
    joint.add(elbow);
    spine.add(joint);
    return { joint, elbow, hand };
  };
  const armL = arm(-1);
  const armR = arm(1);

  const wound = kind === 'father' ? wounds(palette, armR.elbow, spine, 0.168) : undefined;

  const skeleton: Skeleton = { root, hips, spine, neck, left, right, armL, armR };
  const move = posture(kind);

  return {
    root,
    hands: { left: armL.hand, right: armR.hand },
    chest: spine,
    head: neck,
    headSize: h,
    shins: { left: left.knee, right: right.knee },
    shin: b.shin,
    wound,
    set(pose) {
      move(skeleton, pose, 0);
      tail.rotation.z = pose.hair + pose.nod * 0.3;
      if (skirt) {
        // Sitting, the cloth lies along the thighs.
        skirt.rotation.z = pose.skirt + Math.max(0, (pose.legL + pose.legR) / 2) * 0.62;
        skirt.scale.y = 1 - Math.min(0.3, Math.max(0, (pose.legL + pose.legR) / 2) * 0.18);
      }
    },
  };
}
