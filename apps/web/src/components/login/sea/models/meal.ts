/**
 * The meal after the dance: the tray she carries the salteñas out on, level between her hands, and the one in each of
 * their right hands, bitten down as they eat. And the sea lettuce she holds out to the turtle first.
 */
import * as THREE from 'three';
import { clamp, smooth } from '../../../../lib/sea/math';
import type { Pose } from '../../../../lib/sea/pose';
import { makeSaltena } from './kitchen';
import { dice, standard } from './materials';
import type { PersonModel } from './person';
import { surface } from './surfaces';
import { board, joiner } from './timber';

export interface MealModel {
  set(pose: Pose): void;
}

/** The tray: `long` runs out ahead of her and `wide` from hand to hand. */
const TRAY = { long: 0.52, wide: 0.36 } as const;
/**
 * Where each salteña lies on it, ahead of and across from its middle: three in the row towards us as she walks to the
 * sea, two behind them. The last is the first to go.
 */
const LAID = [
  [-0.16, 0.075],
  [0, 0.075],
  [0.16, 0.075],
  [-0.08, -0.075],
  [0.08, -0.075],
] as const;

const EATERS = ['father', 'twinA', 'twinB', 'mother'] as const;

const [elbow, hand] = [new THREE.Vector3(), new THREE.Vector3()];

/**
 * Where what is held in both arms rests: `along` of the way from her elbows (0) to her hands (1), between the two arms,
 * in the person's own metres. It follows the pose, and whatever is put there stays level.
 */
export function inArms(who: PersonModel, along: number, out: THREE.Vector3): THREE.Vector3 {
  out.set(0, 0, 0);
  for (const side of [who.hands.left, who.hands.right]) {
    // A hand hangs from its forearm, which turns at the elbow.
    side.parent!.getWorldPosition(elbow);
    side.getWorldPosition(hand);
    out.addScaledVector(elbow.lerp(hand, along), 0.5);
  }
  return who.root.worldToLocal(out);
}

/** Grows from nothing; at nothing it is not there at all. */
function grow(part: THREE.Object3D, amount: number): void {
  part.visible = amount > 0.02;
  part.scale.setScalar(Math.max(0.001, amount));
}

function makeTray(mother: PersonModel) {
  const root = new THREE.Group();
  root.name = 'tray';
  const random = dice(57);
  const wood = surface('wood', '#8a6038', { vertexColors: true, shine: 0.14, roughness: 0.8 });
  const join = joiner();
  join.add(wood, board(random, [TRAY.long, 0.018, TRAY.wide]).translate(0, 0.009, 0));
  for (const side of [-1, 1]) {
    join.add(wood, board(random, [TRAY.long, 0.035, 0.018]).translate(0, 0.028, side * (TRAY.wide / 2 - 0.009)), 0.85);
    join.add(wood, board(random, [0.018, 0.035, TRAY.wide - 0.036]).translate(side * (TRAY.long / 2 - 0.009), 0.028, 0), 0.85);
  }
  join.build(root);
  const first = makeSaltena();
  const served = LAID.map(([x, z], index) => {
    const one = index === 0 ? first : first.clone();
    one.position.set(x, 0.018, z);
    root.add(one);
    return one;
  });
  // Level in her own metres, so it turns with her.
  mother.root.add(root);
  return { root, served };
}

/** A bunch of sea lettuce, hanging from the fist. */
function makeGreens(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'greens';
  const leaf = standard('#5c9c44', { roughness: 0.6, side: THREE.DoubleSide, emissive: '#24461a', emissiveIntensity: 0.5 });
  const join = joiner();
  const random = dice(61);
  for (let i = 0; i < 7; i += 1) {
    const long = 0.13 + random() * 0.07;
    const blade = new THREE.ConeGeometry(0.028 + random() * 0.012, long, 6).scale(1, 1, 0.25).rotateX(Math.PI).translate(0, -long / 2, 0);
    join.add(leaf, blade.rotateY((i / 7) * Math.PI * 2).rotateZ((random() - 0.5) * 0.7).rotateX((random() - 0.5) * 0.7));
  }
  join.build(root);
  return root;
}

export function makeMeal(father: PersonModel, twinA: PersonModel, twinB: PersonModel, mother: PersonModel): MealModel {
  const tray = makeTray(mother);
  const greens = makeGreens();
  greens.position.y = -0.04;
  mother.hands.right.add(greens);
  const theirs = makeSaltena();
  const holders = { father: [father, theirs], twinA: [twinA, theirs.clone()], twinB: [twinB, theirs.clone()], mother: [mother, makeSaltena()] } as const;
  const held = EATERS.map((who) => {
    const [person, saltena] = holders[who];
    const root = new THREE.Group();
    root.name = 'saltena';
    // At the ends of the fingers, and its flat side just under the middle, so that the fist is round its foot.
    root.position.y = -0.04;
    saltena.position.y = -0.025;
    root.add(saltena);
    person.hands.right.add(root);
    return { who, root };
  });

  return {
    set(pose) {
      grow(tray.root, pose.props.tray);
      if (tray.root.visible) {
        inArms(mother, 1, tray.root.position);
        // Resting on her hands, a little out from them so that it clears her.
        tray.root.position.x += 0.03;
        tray.root.position.y += 0.04;
      }
      tray.served.forEach((one, index) => grow(one, clamp(pose.home.tray - index, 0, 1)));
      grow(greens, pose.meal.greens);
      // Hanging straight down whatever the arm does.
      greens.rotation.z = -(pose.mother.armR + pose.mother.elbowR);
      for (const { who, root } of held) {
        const left = pose.meal[who];
        // Bitten down from its length, and at the last mouthful gone altogether.
        const size = smooth(0, 0.3, left);
        root.visible = left > 0.02;
        root.scale.set(Math.max(0.001, size * (0.3 + 0.7 * left)), Math.max(0.001, size), Math.max(0.001, size));
        // Upright whatever the arm does.
        root.rotation.z = -(pose[who].armR + pose[who].elbowR);
      }
    },
  };
}
