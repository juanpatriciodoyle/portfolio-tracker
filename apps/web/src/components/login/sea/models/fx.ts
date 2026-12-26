/**
 * Spray, bubbles, blood, smoke and sparks: the splash of a blow or an orca through the ice, the crest of a breaking
 * wave, the foot of a waterspout and his breath under the water. Each mote grows from nothing and fades away; none of it
 * changes the game.
 */
import * as THREE from 'three';
import type { Pose } from '../../../../lib/sea/pose';
import { hipHeight } from '../../../../lib/sea/rig';
import type { SeaEvent } from '../../../../lib/sea/world';
import { waveHeight, type Sea } from '../../../../lib/sea/water';
import { dice } from './materials';

interface Mote {
  age: number;
  life: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  grow: number;
  fall: number;
  drag: number;
  alpha: number;
  color: THREE.Color;
  /** Dies when it breaks the surface. */
  submerged: boolean;
}

function points(max: number, additive: boolean, order: number) {
  const geometry = new THREE.BufferGeometry();
  const position = new Float32Array(max * 3);
  const color = new Float32Array(max * 3);
  const size = new Float32Array(max);
  const alpha = new Float32Array(max);
  for (const [name, array, items] of [
    ['position', position, 3],
    ['aColor', color, 3],
    ['aSize', size, 1],
    ['aAlpha', alpha, 1],
  ] as const) {
    geometry.setAttribute(name, new THREE.BufferAttribute(array, items).setUsage(THREE.DynamicDrawUsage));
  }
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { uHalf: { value: 450 } },
    vertexShader: `
      attribute vec3 aColor; attribute float aSize, aAlpha; uniform float uHalf;
      varying vec3 vColor; varying float vAlpha;
      void main() {
        vColor = aColor; vAlpha = aAlpha;
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * view;
        gl_PointSize = aSize * projectionMatrix[1][1] * uHalf / -view.z;
      }`,
    fragmentShader: `
      varying vec3 vColor; varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        gl_FragColor = vec4(vColor, smoothstep(0.5, 0.05, d) * vAlpha);
      }`,
  });
  const cloud = new THREE.Points(geometry, material);
  cloud.frustumCulled = false;
  cloud.renderOrder = order;
  const done = () => {
    for (const name of ['position', 'aColor', 'aSize', 'aAlpha']) geometry.attributes[name]!.needsUpdate = true;
  };
  return { cloud, position, color, size, alpha, material, done };
}

function pool(max: number, additive: boolean, order: number) {
  const out = points(max, additive, order);
  const motes: Mote[] = Array.from({ length: max }, () => ({ age: 1, life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 0, grow: 0, fall: 0, drag: 0, alpha: 0, color: new THREE.Color(), submerged: false }));
  let next = 0;
  return {
    ...out,
    emit(mote: Partial<Mote> & { x: number; y: number; life: number; size: number; alpha: number; color: THREE.Color }) {
      const slot = motes[next]!;
      next = (next + 1) % max;
      Object.assign(slot, { age: 0, z: 0, vx: 0, vy: 0, vz: 0, grow: 0, fall: 0, drag: 0, submerged: false }, mote);
    },
    step(seconds: number, time: number, sea: Sea) {
      motes.forEach((mote, index) => {
        if (mote.age >= mote.life) {
          out.alpha[index] = 0;
          return;
        }
        mote.age += seconds;
        mote.vy -= mote.fall * seconds;
        const slow = Math.exp(-mote.drag * seconds);
        mote.vx *= slow;
        mote.vy *= slow;
        mote.vz *= slow;
        mote.x += mote.vx * seconds;
        mote.y += mote.vy * seconds;
        mote.z += mote.vz * seconds;
        if (mote.submerged && mote.y > waveHeight(mote.x, 0, time, sea) - 0.04) mote.age = mote.life;
        const part = Math.min(1, mote.age / mote.life);
        out.position.set([mote.x, mote.y, mote.z], index * 3);
        out.color.set([mote.color.r, mote.color.g, mote.color.b], index * 3);
        out.size[index] = mote.size + mote.grow * part;
        out.alpha[index] = mote.alpha * Math.min(1, part * 7) * (1 - part) ** 1.3;
      });
      out.done();
    },
  };
}

export interface Fx {
  root: THREE.Group;
  burst(events: readonly SeaEvent[]): void;
  update(pose: Pose, seconds: number, homeAt: { chimney: THREE.Vector3; fire: THREE.Vector3 }): void;
  resize(deviceHeight: number): void;
}

const BLOODS = 6;
const DROPS = 90;

export function makeFx(blood: THREE.Color): Fx {
  const random = dice(77);
  const spray = pool(420, false, 8);
  const bubbles = pool(260, false, 4);
  const smoke = pool(120, false, 6);
  const sparks = pool(90, true, 8);
  // The cold glow the sea gives off where something moves in it, drawn over the water so that it shows in the dark.
  const glow = pool(260, true, 7);
  // The blood is drawn straight from the picture, mote by mote, so it needs no memory of its own.
  const stain = points(BLOODS * DROPS, false, 3);
  const seeds = Array.from({ length: BLOODS * DROPS }, () => [random() * 2 - 1, random() * 2 - 1, random() * 2 - 1, random()] as const);

  const root = new THREE.Group();
  root.add(spray.cloud, bubbles.cloud, smoke.cloud, sparks.cloud, glow.cloud, stain.cloud);

  const white = new THREE.Color('#d7ecf8');
  const foam = new THREE.Color('#a9cbe0');
  const air = new THREE.Color('#9fd4ee');
  const grey = new THREE.Color('#8a94a4');
  const ember = new THREE.Color('#ffab48');
  const plankton = new THREE.Color('#4cc9ff');
  const starry = new THREE.Color('#dfe9ff');
  let lastBoat = Number.NaN;
  const owed = { bubbles: [0, 0], glow: [0, 0], fin: 0, wake: 0, chimney: 0, fire: 0, sparks: 0, star: 0, breath: 0, spout: 0, crest: 0, reef: 0 };
  /** Where the water stands, for splashes that only know where along the sea they are. */
  let tide = 0;
  const last = [new THREE.Vector2(), new THREE.Vector2()];

  const splash = (x: number, y: number, many: number, force: number) => {
    for (let i = 0; i < many; i += 1) {
      const side = random() * 2 - 1;
      spray.emit({
        x: x + side * 1.5,
        y: y + 0.05,
        z: random() * 1.4 - 0.5,
        vx: side * (1 + random() * 2.4) * force,
        vy: (1.2 + random() * 3.4) * force,
        vz: (random() - 0.5) * 1.5,
        fall: 9,
        life: 0.5 + random() * 0.7,
        size: 0.05 + random() * 0.11,
        alpha: 0.85,
        color: random() < 0.6 ? white : foam,
      });
    }
  };

  return {
    root,
    burst(events) {
      for (const event of events) {
        if (event.type === 'splash') splash(event.x, tide, 70, 0.95);
        if (event.type === 'leap') splash(event.x, tide, 26, 0.6);
        if (event.type === 'lunge') continue;
        if (event.type === 'bite' || event.type === 'miss' || event.type === 'struck' || event.type === 'blow') splash(event.x, tide, 90, 1.3);
        if (event.type === 'dive' || event.type === 'surface') splash(event.x, tide, 40, 0.7);
        // Through the ice: water and lumps of it thrown high.
        if (event.type === 'breach') {
          splash(event.x, tide, 120, 1.5);
          for (let i = 0; i < 26; i += 1) {
            spray.emit({ x: event.x + (random() - 0.5) * 1.6, y: tide + 0.1, z: random() - 0.3, vx: (random() - 0.5) * 4, vy: 2 + random() * 4, fall: 9, life: 0.8 + random() * 0.6, size: 0.18 + random() * 0.2, alpha: 0.95, color: white });
          }
        }
        if (event.type === 'flash') {
          splash(event.x, tide, 60, 1.2);
          for (let i = 0; i < 46; i += 1) {
            const angle = random() * Math.PI * 2;
            const speed = 2 + random() * 5;
            sparks.emit({ x: event.x, y: Math.max(0.2, event.y), z: 0.4, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, drag: 4, life: 0.3 + random() * 0.35, size: 0.09 + random() * 0.14, alpha: 0.95, color: white });
          }
        }
        if (event.type === 'lamp') {
          for (let i = 0; i < 60; i += 1) {
            const angle = random() * Math.PI * 2;
            sparks.emit({ x: event.x + Math.cos(angle) * 0.3, y: 8.9 + Math.sin(angle) * 0.3, z: -0.2, vx: Math.cos(angle) * (0.5 + random() * 2), vy: Math.sin(angle) * (0.5 + random() * 2), drag: 1.6, life: 0.8 + random() * 0.9, size: 0.06 + random() * 0.12, alpha: 0.9, color: ember });
          }
        }
      }
    },
    update(pose, seconds, homeAt) {
      const time = pose.time;
      const sea = pose.sea;
      tide = sea.tide;
      const every = (key: 'fin' | 'wake' | 'chimney' | 'fire' | 'sparks' | 'star' | 'breath' | 'spout' | 'crest' | 'reef', rate: number, emit: () => void) => {
        owed[key] += rate * seconds;
        while (owed[key] >= 1) {
          owed[key] -= 1;
          emit();
        }
      };

      pose.sharks.forEach((shark, index) => {
        const was = last[index]!;
        const moving = seconds > 0 ? Math.min(12, Math.hypot(shark.x - was.x, shark.y - was.y) / seconds) : 0;
        was.set(shark.x, shark.y);
        if (shark.alpha < 0.3) return;
        // In the dark, the plankton it stirs glows along its body: the brighter, the faster it goes.
        if (shark.y < 0.1) {
          owed.glow[index]! += (5 + moving * 9) * seconds * shark.alpha * (1 - shark.seen * 0.8);
          while (owed.glow[index]! >= 1) {
            owed.glow[index]! -= 1;
            const back = random() * 2.6;
            glow.emit({ x: shark.x - Math.cos(shark.yaw) * back + (random() - 0.5) * 0.5, y: shark.y - Math.sin(shark.pitch) * back * 0.6 + (random() - 0.5) * 0.6, z: shark.z + (random() - 0.5) * 0.6, vx: (random() - 0.5) * 0.2, vy: random() * 0.2, drag: 1, life: 0.5 + random() * 0.8, size: 0.05 + random() * 0.09, alpha: 0.55, color: plankton, submerged: true });
          }
        }
        // Bubbles rise off whatever is waiting under the boat.
        if (shark.y < -1.5) {
          owed.bubbles[index]! += 13 * seconds * shark.alpha;
          while (owed.bubbles[index]! >= 1) {
            owed.bubbles[index]! -= 1;
            bubbles.emit({ x: shark.x + (random() - 0.5) * 1.6, y: shark.y + 0.3 + random() * 0.3, z: shark.z + 0.5, vx: (random() - 0.5) * 0.3, vy: 1 + random() * 1.1, life: 1.4 + random() * 1.4, size: 0.04 + random() * 0.1, alpha: 0.6, color: air, submerged: true });
          }
        } else if (shark.y > -1) {
          // The fin cuts the water.
          const behind = shark.x - Math.cos(shark.yaw) * 1.1;
          every('fin', 34, () =>
            spray.emit({ x: behind + (random() - 0.5) * 0.3, y: waveHeight(behind, 0, time, sea) + 0.03, z: shark.z + (random() - 0.5) * 0.7, vx: -Math.cos(shark.yaw) * (0.4 + random()), vy: random() * 0.5, fall: 1.6, life: 0.7 + random() * 0.6, size: 0.06 + random() * 0.09, alpha: 0.6, color: foam }),
          );
        }
      });

      // Foam behind the stern while the boat makes way.
      const speed = Number.isNaN(lastBoat) || seconds <= 0 ? 0 : (pose.boat.x - lastBoat) / seconds;
      lastBoat = pose.boat.x;
      if (Math.abs(speed) > 0.7 && Math.abs(speed) < 20 && pose.boat.y - sea.tide < 0.6 && sea.ice < 0.5) {
        const way = Math.sign(speed);
        every('wake', Math.abs(speed) * 11, () => {
          const x = pose.boat.x - way * (2.1 + random() * 0.3);
          spray.emit({ x, y: waveHeight(x, 0, time, sea) + 0.02, z: random() * 1.6 - 0.5, vx: -way * random() * 0.4, vy: random() * 0.35, fall: 0.8, life: 0.8 + random() * 0.9, size: 0.07 + random() * 0.12, grow: 0.1, alpha: 0.5, color: foam });
        });
      }

      const { chimney, fire } = homeAt;
      every('chimney', 6 * pose.home.chimney, () =>
        smoke.emit({ x: chimney.x + (random() - 0.5) * 0.12, y: chimney.y, z: chimney.z + pose.home.z, vx: 0.1 + random() * 0.18, vy: 0.45 + random() * 0.3, life: 3 + random() * 1.5, size: 0.22, grow: 0.9, alpha: 0.2, color: grey }),
      );
      every('fire', 4 * pose.home.fire, () =>
        smoke.emit({ x: fire.x + (random() - 0.5) * 0.15, y: fire.y + 0.3, z: fire.z + pose.home.z, vx: 0.08 + random() * 0.15, vy: 0.55 + random() * 0.3, life: 2 + random(), size: 0.14, grow: 0.55, alpha: 0.13, color: grey }),
      );
      every('sparks', 7 * pose.home.fire, () =>
        sparks.emit({ x: fire.x + (random() - 0.5) * 0.3, y: fire.y, z: fire.z + pose.home.z + 0.1, vx: (random() - 0.5) * 0.4, vy: 0.5 + random() * 0.9, drag: 0.5, life: 0.7 + random(), size: 0.035, alpha: 0.9, color: ember }),
      );

      pose.blood.forEach((cloud, c) => {
        for (let i = 0; i < DROPS; i += 1) {
          const index = c * DROPS + i;
          const [a, b, d, e] = seeds[index]!;
          const spread = 0.16 + Math.sqrt(cloud.age) * (0.4 + e * 0.3);
          // Thick at the heart, thinning outwards and curling as it goes.
          const reach = spread * (0.35 + Math.abs(a * b));
          const curl = a * 7 + cloud.age * (0.5 + e);
          stain.position.set([cloud.x + Math.cos(curl) * reach * (0.6 + e), Math.min(-0.08, cloud.y + Math.sin(curl * 1.3) * reach * 0.55 + b * 0.12 - cloud.age * 0.05), 0.5 + d * spread * 0.3], index * 3);
          stain.color.set([blood.r, blood.g, blood.b], index * 3);
          stain.size[index] = 0.3 + e * 0.45 + cloud.age * 0.09;
          stain.alpha[index] = cloud.alpha * (0.07 + e * 0.13);
        }
      });
      stain.done();

      // White water where the swell breaks over a reef's tip, the only sign of it in the dark.
      if (sea.tide < -0.4) {
        for (const reef of pose.weather.reefs) {
          if (reef.alpha < 0.5) continue;
          every('reef', 7, () =>
            spray.emit({ x: reef.x + (random() - 0.5) * 0.9, y: waveHeight(reef.x, 0, time, sea) + 0.02, z: random() * 0.6, vx: (random() - 0.5) * 0.7, vy: 0.25 + random() * 0.6, fall: 1.6, life: 0.6 + random() * 0.6, size: 0.05 + random() * 0.09, alpha: 0.55, color: foam }),
          );
        }
      }

      // His breath, while he is down.
      if (pose.gear.diving > 0.5 && pose.gear.tether > 0.5) {
        const dad = pose.father;
        const up = hipHeight('father') + 0.75;
        const [x, y] = [dad.x - Math.sin(dad.roll) * up, dad.y + Math.cos(dad.roll) * up];
        every('breath', 11, () => bubbles.emit({ x: x + (random() - 0.5) * 0.12, y, z: dad.z + 0.15, vx: (random() - 0.5) * 0.2, vy: 0.8 + random() * 0.7, life: 1.4 + random(), size: 0.04 + random() * 0.08, alpha: 0.75, color: air, submerged: true }));
      }

      // Spray torn off the foot of a waterspout while it touches.
      const { spout } = pose.weather;
      if (spout.alpha > 0.4 && spout.lift < 0.5) {
        every('spout', 60 * spout.alpha, () => {
          const side = random() * 2 - 1;
          spray.emit({ x: spout.x + side * 0.9, y: sea.tide + 0.05, z: random() - 0.4, vx: side * (0.6 + random() * 2), vy: 1.2 + random() * 3, fall: 6, life: 0.5 + random() * 0.6, size: 0.06 + random() * 0.14, alpha: 0.7, color: random() < 0.5 ? white : foam });
        });
      }

      // And off the lip of a wave about to break.
      for (const ridge of sea.ridges) {
        if (ridge.foam < 0.6 || ridge.height < 0.5) continue;
        every('crest', 34 * ridge.foam, () =>
          spray.emit({ x: ridge.x + ridge.face * (0.25 + random() * 0.2), y: sea.tide + ridge.height * (0.85 + random() * 0.2), z: random() * 2.4 - 1.6, vx: ridge.face * (1.5 + random() * 2), vy: 0.3 + random(), fall: 5, life: 0.4 + random() * 0.5, size: 0.06 + random() * 0.12, alpha: 0.75, color: white }),
        );
      }

      // A fallen star sheds sparks, on its way down and where it floats.
      every('star', 90 * pose.star.glow, () =>
        sparks.emit({ x: pose.star.x + (random() - 0.5) * 0.18, y: pose.star.y + (random() - 0.5) * 0.18, z: 0.3, vx: (random() - 0.5) * 0.5, vy: random() * 0.7, fall: 0.5, drag: 1.5, life: 0.6 + random() * 1, size: 0.05 + random() * 0.09, alpha: 0.9, color: starry }),
      );

      spray.step(seconds, time, sea);
      bubbles.step(seconds, time, sea);
      smoke.step(seconds, time, sea);
      sparks.step(seconds, time, sea);
      glow.step(seconds, time, sea);
    },
    resize(deviceHeight) {
      for (const each of [spray, bubbles, smoke, sparks, glow, stain]) each.material.uniforms.uHalf!.value = deviceHeight / 2;
    },
  };
}
