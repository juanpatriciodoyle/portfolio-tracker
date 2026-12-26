/**
 * The rare sights of a crossing: a whale whose dark back rises under the boat, a pale ghost ship that answers their light
 * lamp by lamp, and a rain of shooting stars far off, which the water mirrors. Each stands where the pose puts it.
 */
import * as THREE from 'three';
import { smooth } from '../../../../lib/sea/math';
import { GHOST_LAMPS, type Pose } from '../../../../lib/sea/pose';
import { fading, selfLit } from './friends';
import { dice, glowSprite, mesh, noise, rope } from './materials';
import { fin, loft } from './shark';

export interface SightsModel {
  root: THREE.Group;
  set(pose: Pose): void;
}

/** How far above the whale's place (its middle) its back is: flat amidships, for the boat to rest on. */
export const WHALE_BACK = 1.35;
/** The whale from nose to tail, in metres: its nose this far ahead of its place. */
const NOSE = 5.6;
const LONG = 11.6;

/** Its outline at `x`, as heights under the top of its back, and its half width. */
const top = (x: number): number => (x > 3.6 ? -1.1 * ((x - 3.6) / 2) ** 2.2 : x < -2.2 ? -1.18 * ((-2.2 - x) / 3.8) ** 1.5 : 0);
const belly = (x: number): number => -2.72 + (x >= 0.4 ? 1.55 * ((x - 0.4) / 5.2) ** 2.4 : 1.4 * ((0.4 - x) / 6.4) ** 1.6);
const beam = (x: number): number => (x >= 0.4 ? 1.35 * Math.max(0, 1 - ((x - 0.4) / 5.2) ** 2.6) ** 0.55 + 0.04 : 1.35 * (1 - ((0.4 - x) / 6.6) ** 1.5) + 0.04);

/** Dark slate over the back with paler mottling, a pale grooved belly, and barnacles on the head. */
function whaleSkin(): THREE.BufferGeometry {
  const geometry = loft(110, 48, 0, 1, (s, angle) => {
    const x = NOSE - s * LONG;
    const [up, across] = [Math.cos(angle), Math.sin(angle)];
    const [high, low] = [top(x), belly(x)];
    const middle = high - (high - low) * 0.4;
    const y = up >= 0 ? middle + (high - middle) * up ** 0.65 : middle - (middle - low) * (-up) ** 0.85;
    return [x, y, Math.sign(across) * Math.abs(across) ** 0.75 * beam(x)];
  });
  const position = geometry.attributes.position!;
  const uv = geometry.attributes.uv!;
  const colors = new Float32Array(position.count * 3);
  const back = new THREE.Color('#132235');
  const flank = new THREE.Color('#253d54');
  const pale = new THREE.Color('#7b93a2');
  const speck = new THREE.Color('#9eaeb6');
  const shade = new THREE.Color();
  for (let i = 0; i < position.count; i += 1) {
    const [s, angle] = [uv.getX(i), uv.getY(i) * Math.PI * 2];
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const up = Math.cos(angle);
    shade.copy(back).lerp(flank, smooth(0.5, -0.3, up));
    shade.lerp(flank, Math.max(0, noise(x * 1.7, y * 2.4, z * 1.9) - 0.52) * 1.5);
    shade.lerp(pale, smooth(-0.35, -0.75, up));
    if (up < -0.55 && s < 0.56 && Math.sin(angle * 44) > 0.35) shade.multiplyScalar(0.6);
    if (s < 0.2 && up > -0.1 && noise(x * 11, y * 11, z * 11) > 0.76) shade.lerp(speck, 0.5);
    shade.toArray(colors, i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

/** Puffs of mist in the blow. */
const PUFFS = 24;

function makeWhale(halo: THREE.Texture) {
  const skin = selfLit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3 }), 0.26, 0.6);
  const dark = selfLit(new THREE.MeshStandardMaterial({ color: '#15263a', roughness: 0.3 }), 0.26, 0.6);
  const light = selfLit(new THREE.MeshStandardMaterial({ color: '#56728a', roughness: 0.45 }), 0.3, 0.45);
  const eyeball = selfLit(new THREE.MeshStandardMaterial({ color: '#05080c', roughness: 0.15 }), 0.2);
  const glint = selfLit(new THREE.MeshStandardMaterial({ color: '#dfeaff', roughness: 0.3 }), 0.9);

  // All in metres under the top of its back, which is what the outline is drawn in.
  const body = new THREE.Group();
  const hide = mesh(whaleSkin(), skin);
  hide.name = 'whale-body';
  const dorsal = fin((f) => {
    f.moveTo(-2.9, -0.3);
    f.bezierCurveTo(-3.15, 0.08, -3.45, 0.3, -3.95, 0.34);
    f.bezierCurveTo(-3.7, 0.14, -3.65, -0.15, -3.72, -0.6);
    f.lineTo(-2.9, -0.3);
  }, 0.12);
  body.add(hide, mesh(dorsal, dark));
  // The flukes, spread flat, which beat slowly.
  const fluke = fin((f) => {
    f.moveTo(0.15, 0.08);
    f.bezierCurveTo(-0.25, 0.35, -0.5, 1.15, -1.05, 1.45);
    f.bezierCurveTo(-0.92, 0.8, -0.8, 0.25, -0.66, 0);
    f.bezierCurveTo(-0.8, -0.25, -0.92, -0.8, -1.05, -1.45);
    f.bezierCurveTo(-0.5, -1.15, -0.25, -0.35, 0.15, -0.08);
    f.lineTo(0.15, 0.08);
  }, 0.08);
  fluke.rotateX(Math.PI / 2);
  const tail = mesh(fluke, dark, -5.8, -1.22, 0);
  body.add(tail);
  const paddle = fin((f) => {
    f.moveTo(0.1, 0);
    f.bezierCurveTo(-0.25, -0.5, -0.9, -1.35, -1.6, -1.5);
    f.bezierCurveTo(-1.35, -1.0, -0.85, -0.35, -0.55, 0);
    f.lineTo(0.1, 0);
  }, 0.08);
  for (const side of [-1, 1]) {
    const flipper = mesh(paddle, light, 2, -2, side * 1.05);
    flipper.rotation.x = -side * 0.75;
    const eye = mesh(new THREE.SphereGeometry(0.075, 12, 8), eyeball, 3.9, -1.2, side * 1.03);
    const shine = mesh(new THREE.SphereGeometry(0.025, 8, 6), glint, 3.93, -1.17, side * 1.1);
    const hole = mesh(new THREE.SphereGeometry(1, 10, 6), eyeball, 3.45, -0.005, side * 0.08);
    hole.scale.set(0.14, 0.025, 0.045);
    body.add(flipper, eye, shine, hole);
  }
  const fade = fading(body);

  const spout = new THREE.Group();
  spout.name = 'spout';
  spout.position.set(3.45, 0.02, 0);
  const random = dice(61);
  const puffs = Array.from({ length: PUFFS }, (_, i) => {
    const material = new THREE.SpriteMaterial({ map: halo, color: '#d8eeff', transparent: true, depthWrite: false, fog: false, opacity: 0 });
    const sprite = new THREE.Sprite(material);
    sprite.renderOrder = 8;
    spout.add(sprite);
    return { sprite, material, lead: (i + random() * 0.7) / PUFFS, side: random() * 2 - 1, deep: random() - 0.5 };
  });

  const back = new THREE.Group();
  back.position.y = WHALE_BACK;
  back.add(body, spout);
  const root = new THREE.Group();
  root.name = 'whale';
  root.add(back);

  return {
    root,
    set(pose: Pose) {
      const at = pose.sights.whale;
      root.visible = at.alpha > 0.01;
      if (!root.visible) return;
      root.position.set(at.x, at.y, at.z);
      root.rotation.y = at.yaw;
      fade(at.alpha);
      tail.rotation.z = Math.sin(pose.time * 1.3) * 0.14;
      spout.visible = at.blow > 0.01;
      const tall = 2.9 * (0.4 + 0.6 * at.blow);
      for (const { sprite, material, lead, side, deep } of puffs) {
        // Each puff rises fast, slows and spreads, and starts again once it has faded away.
        const risen = (pose.time * 0.85 + lead) % 1;
        sprite.position.set(side * (0.1 + 1.05 * risen * risen), tall * risen * (2 - risen), deep * 0.5 * risen);
        sprite.scale.setScalar(0.55 + risen * 1.35);
        material.opacity = at.blow * at.alpha * smooth(0, 0.1, risen) * (1 - risen) * 0.62;
      }
    },
  };
}

/** Where the ghost ship's lamps hang, in its own metres, in the order they are lit: from its bow (-x) to its stern. */
export const GHOST_LAMP_SPOTS: readonly (readonly [number, number])[] = [
  [-5.35, 2.1],
  [-2.2, 4.5],
  [0, 5.9],
  [2.4, 4.3],
  [4.1, 2.35],
];

/** Pale cloth and timber with a light of their own, thinning away to mist towards the water. */
function spectral(color: string, opacity: number, time: { value: number }): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.6, roughness: 1, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vShip;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvShip = transformed;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vShip;\nuniform float uTime;').replace(
      '#include <opaque_fragment>',
      `#include <opaque_fragment>
      gl_FragColor.a *= smoothstep(-0.35, 1.3, vShip.y) * (0.82 + 0.18 * sin(vShip.y * 4.0 - uTime * 1.6 + vShip.x * 0.7));`,
    );
  };
  material.customProgramCacheKey = () => 'spectral';
  return material;
}

/** A tattered sail: `wide` and `tall`, bellied, its foot ragged and holes through it. Centred, facing +z. */
function sailCloth(wide: number, tall: number, seed: number): THREE.BufferGeometry {
  const random = dice(seed);
  const geometry = new THREE.PlaneGeometry(wide, tall, 14, 10);
  const position = geometry.attributes.position!;
  for (let i = 0; i < position.count; i += 1) {
    const [x, y] = [position.getX(i), position.getY(i)];
    const [across, up] = [x / wide + 0.5, y / tall + 0.5];
    const ragged = up < 0.05 ? random() * 0.34 * tall : 0;
    position.setXYZ(i, x * (1 - 0.08 * up), y + ragged, -Math.sin(Math.PI * across) * Math.sin(Math.PI * (0.15 + 0.7 * up)) * 0.38);
  }
  // Torn: a few ragged holes through it.
  const holes = Array.from({ length: 4 }, () => ({ x: (random() - 0.5) * wide * 0.75, y: (random() - 0.5) * tall * 0.65, radius: 0.09 + random() * 0.15 }));
  const index = Array.from(geometry.getIndex()!.array);
  const kept: number[] = [];
  for (let face = 0; face < index.length; face += 3) {
    const corners = index.slice(face, face + 3);
    const [x, y] = [corners.reduce((sum, i) => sum + position.getX(i), 0) / 3, corners.reduce((sum, i) => sum + position.getY(i), 0) / 3];
    if (!holes.some((hole) => Math.hypot(x - hole.x, y - hole.y) < hole.radius * (0.65 + random() * 0.7))) kept.push(...corners);
  }
  geometry.setIndex(kept);
  geometry.computeVertexNormals();
  return geometry;
}

/** A three-masted ship, bow towards -x, the water at y = 0. Every part is shaped where it stands, for the mist. */
function makeGhost(halo: THREE.Texture) {
  const time = { value: 0 };
  const hullWood = spectral('#6fa6c4', 0.3, time);
  const cloth = spectral('#d6f0fa', 0.3, time);
  const spar = spectral('#a9d6ea', 0.46, time);

  const ship = new THREE.Group();
  const outline = new THREE.Shape();
  outline.moveTo(-4.4, 1.5);
  outline.quadraticCurveTo(-3.9, -0.15, -2.6, -0.35);
  outline.lineTo(2.9, -0.35);
  outline.quadraticCurveTo(3.85, -0.1, 4, 1.85);
  outline.lineTo(2.25, 1.75);
  outline.lineTo(2.1, 1.05);
  outline.lineTo(-2.5, 0.95);
  outline.lineTo(-2.7, 1.35);
  outline.lineTo(-4.4, 1.5);
  const hull = new THREE.ExtrudeGeometry(outline, { depth: 1.2, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.22, bevelSegments: 2, curveSegments: 16 });
  hull.translate(0, 0, -0.6);
  ship.add(mesh(hull, hullWood));
  // The rails along her deck and the line of her keel, to draw her shape.
  for (const z of [-0.82, 0.82]) {
    ship.add(
      rope([[-4.4, 1.52, 0], [-2.7, 1.38, z], [-2.45, 1, z], [2.08, 1.1, z], [2.26, 1.78, z], [4, 1.88, z * 0.6]], 0.024, spar, 48),
      rope([[-4.3, 1.2, 0], [-3.4, 0.2, z], [0, 0.25, z], [3, 0.3, z], [3.85, 1, z * 0.6]], 0.018, spar, 32),
    );
  }

  const masts = [
    { x: -2.2, to: 4.35 },
    { x: 0, to: 5.75 },
    { x: 2.4, to: 4.15 },
  ];
  for (const { x, to } of masts) {
    const geometry = new THREE.CylinderGeometry(0.035, 0.075, to - 0.6, 8);
    geometry.translate(x, (to + 0.6) / 2, 0);
    ship.add(mesh(geometry, spar));
  }
  // Square sails on their yards, braced round so that we see them.
  const braced = 0.72;
  [
    { x: -2.2, foot: 1.9, head: 3.7, wide: 2.2 },
    { x: 0, foot: 1.6, head: 3.55, wide: 2.8 },
    { x: 0, foot: 3.8, head: 5.05, wide: 2 },
    { x: 2.4, foot: 2.2, head: 3.6, wide: 1.8 },
  ].forEach(({ x, foot, head, wide }, i) => {
    const sail = sailCloth(wide, head - foot, 17 + i * 5);
    sail.rotateY(braced);
    sail.translate(x + 0.06, (foot + head) / 2, 0.06);
    const yard = new THREE.CylinderGeometry(0.028, 0.028, wide + 0.2, 6);
    yard.rotateZ(Math.PI / 2);
    yard.rotateY(braced);
    yard.translate(x + 0.06, head + 0.02, 0.06);
    ship.add(mesh(sail, cloth), mesh(yard, spar));
  });
  const bowsprit: [number, number, number][] = [[-4.1, 1.42, 0], [-5.35, 2.05, 0]];
  ship.add(rope(bowsprit, 0.04, spar, 4));
  const stays: [number, number, number][][] = [
    [[-5.3, 2.03, 0], [-2.2, 4.32, 0]],
    [[-2.2, 4.32, 0], [0, 5.72, 0]],
    [[0, 5.72, 0], [2.4, 4.12, 0]],
    [[2.4, 4.12, 0], [3.95, 1.9, 0]],
  ];
  for (const stay of stays) ship.add(rope(stay, 0.012, spar, 4));
  // A forked pennant at the main truck.
  const fork = new THREE.Shape();
  fork.moveTo(0, 5.72);
  fork.lineTo(1.25, 5.66);
  fork.lineTo(0.82, 5.6);
  fork.lineTo(1.1, 5.46);
  fork.lineTo(0, 5.5);
  ship.add(mesh(new THREE.ShapeGeometry(fork), cloth));
  const fade = fading(ship);

  const dim = new THREE.Color('#2b4658');
  const bright = new THREE.Color('#e6fcff');
  const lamps = Array.from({ length: GHOST_LAMPS }, (_, i) => {
    const [x, y] = GHOST_LAMP_SPOTS[i]!;
    const glass = new THREE.MeshBasicMaterial({ color: dim, transparent: true, toneMapped: false });
    const core = mesh(new THREE.SphereGeometry(0.14, 12, 8), glass, x, y, 0.1);
    const glow = glowSprite(halo, '#a8ecff', 1.8);
    glow.position.set(x, y, 0.12);
    glow.name = 'ghost-lamp';
    return { glass, core, glow };
  });
  const mist = [
    [-2.8, 0.25],
    [0.4, 0.1],
    [3, 0.3],
  ].map(([x, y]) => {
    const sprite = glowSprite(halo, '#6fb7d8', 4.6);
    sprite.position.set(x!, y!, 0.5);
    sprite.scale.set(5.2, 2.4, 1);
    return sprite;
  });

  const root = new THREE.Group();
  root.name = 'ghost';
  root.add(ship, ...lamps.flatMap(({ core, glow }) => [core, glow]), ...mist);

  return {
    root,
    set(pose: Pose) {
      const at = pose.sights.ghost;
      root.visible = at.alpha > 0.01;
      if (!root.visible) return;
      root.position.set(at.x, at.y + Math.sin(pose.time * 0.7) * 0.06, at.z);
      root.rotation.z = Math.sin(pose.time * 0.53) * 0.012;
      time.value = pose.time % 600;
      fade(at.alpha);
      lamps.forEach(({ glass, glow }, i) => {
        const lit = THREE.MathUtils.clamp(at.lamps[i] ?? 0, 0, 1);
        glass.color.copy(dim).lerp(bright, lit);
        glass.opacity = at.alpha;
        (glow.material as THREE.SpriteMaterial).opacity = at.alpha * lit * 0.9;
        glow.scale.setScalar(1.3 + 0.7 * lit);
      });
      for (const sprite of mist) (sprite.material as THREE.SpriteMaterial).opacity = at.alpha * 0.13;
    },
  };
}

const METEORS = 14;
/** The way they all fall: down and to the left. */
const FALL = Math.PI + 0.62;

/** A streak, its head at the origin and its tail a metre back along -x: bright at the head, soft at the edges. */
function streakGeometry(): THREE.BufferGeometry {
  // Each cross cut: how far back, its half width and how bright its middle is.
  const cuts = [
    [0, 0.34, 1],
    [-0.07, 0.5, 0.75],
    [-0.36, 0.32, 0.3],
    [-1, 0.04, 0],
  ] as const;
  const points: number[] = [];
  const colors: number[] = [];
  const faces: number[] = [];
  for (const [x, half, glow] of cuts) {
    points.push(x, half, 0, x, 0, 0, x, -half, 0);
    colors.push(0, 0, 0, glow, glow, glow, 0, 0, 0);
  }
  for (let i = 0; i < cuts.length - 1; i += 1) {
    for (const row of [0, 1]) {
      const a = i * 3 + row;
      faces.push(a, a + 1, a + 3, a + 3, a + 1, a + 4);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(faces);
  return geometry;
}

/** Numbers from 0 to 1 that change only when a streak begins again. */
const lot = (i: number, turn: number, salt: number): number => {
  const value = Math.sin(i * 12.9898 + turn * 78.233 + salt * 37.719) * 43758.5453;
  return value - Math.floor(value);
};

/**
 * A rain of shooting stars, far off and high, round `x`. All of it follows from the sight's own time: each streak fades
 * out before it starts again somewhere else. They are far enough away for the water to mirror the lower ones.
 */
function makeMeteors(halo: THREE.Texture) {
  const random = dice(103);
  const falls = Array.from({ length: METEORS }, (_, i) => ({
    x: -90 + (180 * (i + random())) / METEORS,
    y: 12 + random() ** 1.6 * 30,
    z: -190 + random() * 60,
    period: 1.7 + random() * 1.7,
    lead: random() * 5,
    travel: 8 + random() * 6,
    long: 8 + random() * 9,
    tilt: (random() - 0.5) * 0.1,
  }));
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide });
  const streaks = new THREE.InstancedMesh(streakGeometry(), material, METEORS);
  streaks.name = 'streaks';
  streaks.frustumCulled = false;
  streaks.renderOrder = 1;
  const tint = new THREE.Color('#e2ebff');
  const color = new THREE.Color();
  // Given their colours now, so that the shader is compiled with them.
  for (let i = 0; i < METEORS; i += 1) streaks.setColorAt(i, color.set(0, 0, 0));
  const heads = falls.map(() => glowSprite(halo, tint, 2.6));

  const root = new THREE.Group();
  root.name = 'meteors';
  root.add(streaks, ...heads);
  const matrix = new THREE.Matrix4();
  const place = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const size = new THREE.Vector3();
  const axis = new THREE.Vector3(0, 0, 1);

  return {
    root,
    set(pose: Pose) {
      const { x, alpha, time } = pose.sights.meteors;
      root.visible = alpha > 0.01;
      if (!root.visible) return;
      root.position.x = x;
      falls.forEach((fall, i) => {
        const rounds = (time + fall.lead) / fall.period;
        const again = Math.floor(rounds);
        const part = rounds - again;
        const bright = alpha * smooth(0, 0.14, part) * (1 - smooth(0.55, 1, part));
        const angle = FALL + fall.tilt;
        place.set(
          fall.x + (lot(i, again, 1) - 0.5) * 16 + Math.cos(angle) * fall.travel * part,
          fall.y + (lot(i, again, 2) - 0.5) * 6 + Math.sin(angle) * fall.travel * part,
          fall.z,
        );
        // It grows out of nothing as it goes.
        size.set(fall.long * (0.3 + 0.7 * smooth(0, 0.35, part)), 0.6, 1);
        streaks.setMatrixAt(i, matrix.compose(place, turn.setFromAxisAngle(axis, angle), size));
        streaks.setColorAt(i, color.copy(tint).multiplyScalar(bright));
        const head = heads[i]!;
        head.position.copy(place);
        (head.material as THREE.SpriteMaterial).opacity = bright;
      });
      streaks.instanceMatrix.needsUpdate = true;
      streaks.instanceColor!.needsUpdate = true;
    },
  };
}

export function makeSights(halo: THREE.Texture): SightsModel {
  const sights = [makeWhale(halo), makeGhost(halo), makeMeteors(halo)];
  const root = new THREE.Group();
  root.add(...sights.map((sight) => sight.root));
  return {
    root,
    set(pose) {
      for (const sight of sights) sight.set(pose);
    },
  };
}
