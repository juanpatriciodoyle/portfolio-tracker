/**
 * The works that turn the lamp: a toothed wheel, and the clock on the tower's back wall with the weight that hangs from its
 * drum, wound up by the twins' crank.
 */
import * as THREE from 'three';
import { lerp } from '../../../../lib/sea/math';
import { GEAR, TOWER, towerRadius } from '../../../../lib/sea/tower';
import { batch } from './masonry';
import { cylinder, mesh } from './materials';

/** Metres from one tooth of a gear to the next, round its pitch circle: the same on all, so that they mesh. */
const TOOTH = 0.04;

/** A toothed wheel of that pitch radius, pierced between four spokes where there is room for it. */
export function cog(radius: number): THREE.ExtrudeGeometry {
  const teeth = Math.round((Math.PI * 2 * radius) / TOOTH);
  const step = (Math.PI * 2) / teeth;
  const [root, tip] = [radius - GEAR.tooth, radius + GEAR.tooth];
  const points = Array.from({ length: teeth }, (_, tooth) =>
    (
      [
        [root, -0.3],
        [tip, -0.17],
        [tip, 0.17],
        [root, 0.3],
      ] as const
    ).map(([out, along]) => new THREE.Vector2(Math.cos((tooth + along) * step) * out, Math.sin((tooth + along) * step) * out)),
  ).flat();
  const shape = new THREE.Shape(points);
  const [inner, outer] = [radius * 0.3, root - 0.012];
  if (outer - inner > 0.018) {
    for (let spoke = 0; spoke < 4; spoke += 1) {
      const [from, to] = [(spoke * Math.PI) / 2 + 0.28, ((spoke + 1) * Math.PI) / 2 - 0.28];
      const hole = new THREE.Path();
      hole.absarc(0, 0, outer, from, to, false);
      hole.absarc(0, 0, inner, to, from, true);
      shape.holes.push(hole);
    }
  }
  return new THREE.ExtrudeGeometry(shape, { depth: 0.022, bevelThickness: 0.004, bevelSize: 0.003, bevelOffset: -0.003, bevelSegments: 1, curveSegments: 8 });
}

/**
 * Where the clockwork hangs: on the back wall to the left, between the first two floors, clear of the locks' panels and the
 * stair. Its height, how far round from the back (radians) and in from the wall; its drum and the line the weight hangs on,
 * across it; and how low and high the middle of the weight goes.
 */
export const CLOCK = { y: TOWER.base + 2.8, angle: 0.7, off: 0.075, drum: -0.12, weight: -0.2, low: TOWER.base + 0.36, high: TOWER.base + 2.3 } as const;
/** The pitch radii of its wheel and pinion, and the size of its weight. */
const WHEEL = 0.13;
const PINION = 0.052;
const WEIGHT = { radius: 0.062, tall: 0.28 } as const;

export interface ClockMaterials {
  wood: THREE.Material;
  brass: THREE.Material;
  iron: THREE.Material;
  dial: THREE.Material;
  cord: THREE.Material;
}

export interface Clockwork {
  root: THREE.Group;
  /** `wound` is how far up the weight is, 0 to 1; `turned` the radians of the drum; `time` swings the pendulum. */
  set(wound: number, turned: number, time: number): void;
}

export function makeClockwork({ wood, brass, iron, dial, cord }: ClockMaterials): Clockwork {
  const root = new THREE.Group();
  root.name = 'clockwork';
  // Turned to lie along the wall, facing the middle of the tower.
  const out = towerRadius(CLOCK.y + 0.2) - CLOCK.off;
  root.position.set(-out * Math.sin(CLOCK.angle), 0, -out * Math.cos(CLOCK.angle));
  root.rotation.y = CLOCK.angle;
  /** A disc facing us. */
  const disc = (radius: number, deep: number) => new THREE.CylinderGeometry(radius, radius, deep, 24).rotateX(Math.PI / 2);

  // The board and the brass frame.
  const fixed = batch().add(wood, new THREE.BoxGeometry(0.44, 0.38, 0.02), 0, CLOCK.y, -0.03);
  for (const side of [-1, 1]) {
    fixed.add(brass, new THREE.BoxGeometry(0.42, 0.028, 0.025), 0, CLOCK.y + side * 0.165, -0.008);
    fixed.add(brass, new THREE.BoxGeometry(0.028, 0.36, 0.025), side * 0.196, CLOCK.y, -0.008);
  }
  const face = { x: 0.09, y: CLOCK.y + 0.05, z: 0.02 };
  fixed.add(brass, new THREE.TorusGeometry(0.072, 0.008, 8, 32), face.x, face.y, face.z + 0.008);
  fixed.add(dial, disc(0.07, 0.012), face.x, face.y, face.z);
  for (let hour = 0; hour < 12; hour += 1) {
    const angle = (hour * Math.PI) / 6;
    fixed.add(iron, new THREE.BoxGeometry(0.006, hour % 3 ? 0.01 : 0.018, 0.003), face.x + Math.sin(angle) * 0.056, face.y + Math.cos(angle) * 0.056, face.z + 0.007, [0, 0, -angle]);
  }
  fixed.into(root);

  const hand = mesh(new THREE.BoxGeometry(0.008, 0.055, 0.003).translate(0, 0.02, 0), iron, face.x, face.y, face.z + 0.012);
  root.add(hand);

  // The drum the line winds on, with the great wheel on its axle.
  const drum = new THREE.Group();
  drum.position.set(CLOCK.drum, CLOCK.y, 0.02);
  const barrel = batch().add(wood, disc(0.074, 0.05));
  for (const z of [-0.016, 0, 0.016]) barrel.add(cord, new THREE.TorusGeometry(0.076, 0.006, 5, 28), 0, 0, z);
  barrel.add(brass, cog(WHEEL), 0, 0, 0.032);
  barrel.add(iron, disc(0.018, 0.1), 0, 0, 0.03);
  barrel.into(drum);
  root.add(drum);

  const pinion = new THREE.Group();
  // Just meshed with the wheel, down and to the right of it.
  pinion.position.set(CLOCK.drum + 0.161, CLOCK.y - 0.086, 0.052);
  batch().add(brass, cog(PINION)).add(iron, disc(0.01, 0.06)).into(pinion);
  root.add(pinion);

  const pendulum = new THREE.Group();
  pendulum.position.set(0.04, CLOCK.y - 0.18, 0.012);
  batch()
    .add(iron, new THREE.BoxGeometry(0.008, 0.28, 0.006), 0, -0.14, 0)
    .add(brass, disc(0.045, 0.016), 0, -0.3, 0)
    .into(pendulum);
  root.add(pendulum);

  const line = cylinder(0.006, 0.006, 1, cord, CLOCK.weight, CLOCK.y, 0.02, 6);
  root.add(line);
  const weight = new THREE.Group();
  weight.name = 'weight';
  weight.position.set(CLOCK.weight, CLOCK.low, 0.02);
  const load = batch().add(iron, new THREE.CylinderGeometry(WEIGHT.radius, WEIGHT.radius, WEIGHT.tall, 18));
  for (const side of [-1, 1]) load.add(brass, new THREE.CylinderGeometry(WEIGHT.radius + 0.004, WEIGHT.radius + 0.004, 0.024, 18), 0, (side * WEIGHT.tall) / 2, 0);
  // The ring the line is tied to, on its stem.
  load.add(brass, new THREE.BoxGeometry(0.012, 0.03, 0.012), 0, WEIGHT.tall / 2 + 0.01, 0).add(brass, new THREE.TorusGeometry(0.022, 0.006, 6, 16), 0, WEIGHT.tall / 2 + 0.03, 0);
  load.into(weight);
  root.add(weight);

  const set = (wound: number, turned: number, time: number) => {
    // Clockwise winds the line up, which hangs off the drum's left.
    drum.rotation.z = -turned;
    pinion.rotation.z = turned * (WHEEL / PINION);
    hand.rotation.z = -turned / 6;
    pendulum.rotation.z = 0.22 * Math.sin(time * 3.1);
    weight.position.y = lerp(CLOCK.low, CLOCK.high, wound);
    const length = CLOCK.y - (weight.position.y + WEIGHT.tall / 2 + 0.05);
    line.scale.y = length;
    line.position.y = CLOCK.y - length / 2;
  };
  set(0, 0, 0);
  return { root, set };
}
