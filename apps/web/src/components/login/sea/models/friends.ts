/**
 * The friends a trip may bring: a dog on a floating crate, a sea turtle caught in a net and a fisherman in a skiff with
 * no light. Each stands where the pose puts it, facing `yaw` (0 towards +x), and is drawn only while its alpha lasts.
 * The dog's place is what it sits on (its crate hangs below that); the turtle's and the skiff's is the water at their
 * middle.
 */
import * as THREE from 'three';
import { drynessAt } from '../../../../lib/sea/creatureLook';
import { homeHeight } from '../../../../lib/sea/ground';
import { clamp, lerp } from '../../../../lib/sea/math';
import { figurePose, type FigurePose, type Pose } from '../../../../lib/sea/pose';
import { RESCUE } from '../../../../lib/sea/rescue';
import * as rig from '../../../../lib/sea/rig';
import { box, cylinder, glowSprite, limb, mesh, planks, rope, standard, type Palette } from './materials';
import { makePerson } from './person';

export interface FriendsModel {
  root: THREE.Group;
  set(pose: Pose): void;
}

/** How far below the dog the bottom of its crate is. */
const CRATE = 0.44;

/**
 * Every material under `root`, faded together from the opacity it was made with, and `root` hidden once it is all but
 * gone. All are made see-through as they are built, so that their shaders are compiled that way.
 */
export function fading(root: THREE.Object3D): (alpha: number) => void {
  const from = new Map<THREE.Material, number>();
  root.traverse((part) => {
    for (const material of [(part as THREE.Mesh).material].flat()) if (material) from.set(material, material.opacity);
  });
  for (const material of from.keys()) material.transparent = true;
  return (alpha) => {
    root.visible = alpha > 0.01;
    for (const [material, opacity] of from) material.opacity = opacity * alpha;
  };
}

/** Moonlight is not enough in the dark of the sea: a share of its own colour comes out of it, and a cold `rim`. */
export function selfLit<T extends THREE.MeshStandardMaterial>(material: T, share: number, rim = 0): T {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * ${share.toFixed(3)};`)
      .replace(
        '#include <opaque_fragment>',
        `#include <opaque_fragment>
        gl_FragColor.rgb += vec3(0.2, 0.34, 0.55) * pow(1.0 - saturate(abs(dot(normalize(vViewPosition), normal))), 2.4) * ${rim.toFixed(3)};`,
      );
  };
  material.customProgramCacheKey = () => `self-lit-${share}-${rim}`;
  return material;
}

/** A colour that shows by night: lit by the moon, with a little light of its own. */
const lifted = (color: string, roughness = 0.85, glow = 0.18) => standard(color, { roughness, emissive: color, emissiveIntensity: glow });
const ball = (radius: number, material: THREE.Material, x: number, y: number, z = 0) => mesh(new THREE.SphereGeometry(radius, 16, 12), material, x, y, z);
const capsule = (radius: number, long: number, material: THREE.Material, x: number, y: number, z = 0) => mesh(new THREE.CapsuleGeometry(radius, long, 4, 10), material, x, y, z);

/** A dog sitting up on a wooden crate. Its own metres: what it sits on at y = 0, nose towards +x. */
function makeDog() {
  const fur = lifted('#c48d50');
  const cream = lifted('#ead6b0');
  const dark = lifted('#5a3820');
  const black = lifted('#17100c', 0.35);
  const red = lifted('#c9402f', 0.6, 0.3);
  const glint = lifted('#ffffff', 0.2, 0.9);

  const dog = new THREE.Group();
  const haunch = ball(0.17, fur, -0.15, 0.17);
  haunch.scale.set(1.12, 0.95, 1);
  const back = capsule(0.13, 0.2, fur, -0.03, 0.3);
  back.rotation.z = -0.72;
  const bib = ball(0.095, cream, 0.155, 0.345);
  bib.scale.set(0.6, 1.15, 0.95);
  const neck = capsule(0.072, 0.12, fur, 0.13, 0.47);
  neck.rotation.z = -0.55;
  const collar = mesh(new THREE.TorusGeometry(0.08, 0.016, 8, 20).rotateX(Math.PI / 2), red, 0.135, 0.482, 0);
  collar.rotation.z = -0.55;
  dog.add(haunch, back, ball(0.135, fur, 0.08, 0.37), bib, neck, collar);
  for (const side of [-1, 1]) {
    const paw = ball(0.04, cream, 0.165, 0.033, side * 0.075);
    paw.scale.set(1.35, 0.8, 1);
    const thigh = ball(0.12, fur, -0.11, 0.13, side * 0.12);
    thigh.scale.set(1.15, 0.85, 0.55);
    const shank = capsule(0.036, 0.16, fur, -0.04, 0.042, side * 0.15);
    shank.rotation.z = Math.PI / 2;
    const foot = ball(0.042, cream, 0.08, 0.033, side * 0.15);
    foot.scale.set(1.3, 0.75, 1);
    dog.add(mesh(limb(0.046, 0.033, 0.3), fur, 0.14, 0.33, side * 0.075), paw, thigh, shank, foot);
  }

  const head = new THREE.Group();
  head.name = 'dog-head';
  const skull = ball(0.115, fur, 0.02, 0.06);
  skull.scale.set(1.05, 1, 0.95);
  const muzzle = capsule(0.052, 0.085, cream, 0.135, 0.038);
  muzzle.rotation.z = Math.PI / 2;
  const jaw = new THREE.Group();
  jaw.position.set(0.06, 0.004, 0);
  const chin = capsule(0.028, 0.085, cream, 0.08, -0.016);
  chin.rotation.z = Math.PI / 2;
  const tongue = ball(0.022, red, 0.1, 0.002);
  tongue.scale.set(1.8, 0.4, 1);
  jaw.add(chin, tongue);
  head.add(skull, muzzle, ball(0.028, black, 0.225, 0.056), jaw);
  const ears = [-1, 1].map((side) => {
    const ear = mesh(new THREE.ConeGeometry(0.052, 0.15, 10), dark, -0.028, 0.092, side * 0.104);
    ear.scale.z = 0.45;
    ear.rotation.x = -side * 0.25;
    head.add(ear, ball(0.019, black, 0.108, 0.092, side * 0.078), ball(0.0065, glint, 0.122, 0.1, side * 0.086));
    return ear;
  });

  const tail = new THREE.Group();
  tail.position.set(-0.3, 0.14, 0);
  tail.add(mesh(limb(0.036, 0.018, 0.25), fur), ball(0.026, cream, 0, -0.262));
  dog.add(head, tail);

  // The crate under it, floating, with its slats and a brace across the side we see.
  const wood = standard('#ffffff', { map: planks('#8d6238', 4, 23), roughness: 0.85, emissive: '#3a2410', emissiveIntensity: 0.7 });
  const slat = lifted('#6a4828', 0.9);
  const crate = new THREE.Group();
  crate.name = 'crate';
  crate.add(box(0.74, CRATE - 0.02, 0.56, wood, 0, -CRATE / 2 - 0.01, 0));
  for (const x of [-0.37, 0.37]) for (const z of [-0.28, 0.28]) crate.add(box(0.065, CRATE, 0.065, slat, x, -CRATE / 2, z));
  for (const z of [-0.29, 0.29]) {
    for (const y of [-0.03, 0.03 - CRATE]) crate.add(box(0.74, 0.05, 0.03, slat, 0, y, z));
    const brace = box(0.045, 0.78, 0.022, slat, 0, -CRATE / 2, z * 0.99);
    brace.rotation.z = -1.05 * Math.sign(z);
    crate.add(brace);
  }

  const ride = new THREE.Group();
  ride.add(crate, dog);
  const root = new THREE.Group();
  root.name = 'dog';
  root.add(ride);
  const fadeDog = fading(dog);
  const fadeCrate = fading(crate);

  return {
    root,
    set(pose: Pose) {
      const at = pose.friends.dog;
      root.visible = at.alpha > 0.01;
      if (!root.visible) return;
      root.position.set(at.x, at.y, at.z);
      // Turned a little towards us.
      root.rotation.y = at.yaw - 0.3 * Math.cos(at.yaw);
      fadeDog(at.alpha);
      fadeCrate(at.alpha * at.crate);
      // Lifted off it, the crate is left down by the water as it goes.
      crate.position.y = -(1 - at.crate) * 0.8;
      ride.rotation.z = Math.sin(pose.time * 1.7) * 0.045 * at.crate;
      // Its head jerks up as it barks, and its jaw goes with each bark.
      const bark = at.bark;
      head.position.set(0.16, 0.54 + 0.05 * bark, 0);
      head.rotation.z = 0.55 * bark + Math.sin(pose.time * 1.1) * 0.04;
      jaw.rotation.z = -0.65 * bark * (0.55 + 0.45 * Math.abs(Math.sin(pose.time * 14)));
      for (const ear of ears) ear.rotation.z = Math.PI - 0.4 - 0.4 * bark;
      tail.rotation.z = -2.29 + Math.sin(pose.time * 9) * (0.1 + 0.3 * bark);
    },
  };
}

/** The turtle's shell: a dome of plates, the seams between them dark, with a scalloped edge. */
function shellGeometry(): THREE.BufferGeometry {
  const geometry = new THREE.SphereGeometry(1, 96, 36, 0, Math.PI * 2, 0, Math.PI / 2);
  const position = geometry.attributes.position!;
  const colors = new Float32Array(position.count * 3);
  const plate = new THREE.Color('#56793c');
  const heart = new THREE.Color('#90a04c');
  const edge = new THREE.Color('#7d8e44');
  const seam = new THREE.Color('#1f3017');
  // The middles of the plates: a row down the spine and one down each flank.
  const seeds: [number, number][] = [-0.66, -0.33, 0, 0.33, 0.66].map((x) => [x, 0]);
  for (const x of [-0.46, -0.13, 0.22, 0.56]) seeds.push([x, 0.54], [x, -0.54]);
  const shade = new THREE.Color();
  for (let i = 0; i < position.count; i += 1) {
    const [x, z] = [position.getX(i), position.getZ(i)];
    const out = Math.hypot(x, z);
    let [near, next] = [9, 9];
    for (const [sx, sz] of seeds) {
      const far = Math.hypot(x - sx, z - sz);
      if (far < near) [near, next] = [far, near];
      else if (far < next) next = far;
    }
    if (out > 0.84) shade.copy(out < 0.89 || Math.abs(Math.sin(Math.atan2(z, x) * 11)) < 0.2 ? seam : edge);
    else if (next - near < 0.075) shade.copy(seam);
    else shade.copy(plate).lerp(heart, Math.max(0, 1 - near * 3.4));
    shade.toArray(colors, i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.scale(0.48, 0.3, 0.38);
  return geometry;
}

/** A flipper hanging down from its shoulder, `long` and `wide`, swept back at its tip. */
function paddle(long: number, wide: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(wide * 0.3, 0);
  shape.bezierCurveTo(wide * 0.95, -long * 0.3, wide * 0.4, -long * 0.85, -wide * 0.5, -long);
  shape.bezierCurveTo(-wide * 0.8, -long * 0.7, -wide * 0.65, -long * 0.25, -wide * 0.4, 0);
  shape.lineTo(wide * 0.3, 0);
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.028, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 14 });
  geometry.translate(0, 0, -0.014);
  return geometry;
}

/** How far above its place the turtle's shell is drawn: the rules keep that just under the water. */
const RIDES = 0.09;
/** Where her neck leaves the shell: her head is lifted about here. */
const NECK = { x: 0.43, y: 0.02 } as const;
/** The most she leans with the lie of the sand, in radians, and how far either side of her it is felt for. */
const LEANS = { most: 0.3, over: 0.25 } as const;

/** A sea turtle, nose towards +x, and the net it is caught in. */
function makeTurtle() {
  const skin = lifted('#8aa565', 0.7);
  const under = lifted('#d6c48c', 0.8);
  const rimSkin = lifted('#8a9c4e', 0.6);
  const black = lifted('#0c100a', 0.3);
  const glint = lifted('#ffffff', 0.2, 0.9);
  const shell = selfLit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42 }), 0.22, 0.45);

  const body = new THREE.Group();
  const lip = mesh(new THREE.TorusGeometry(1, 0.055, 8, 48).rotateX(Math.PI / 2), rimSkin, 0, 0.004, 0);
  lip.scale.set(0.48, 0.5, 0.38);
  const plastron = mesh(new THREE.SphereGeometry(1, 32, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), under);
  plastron.scale.set(0.44, 0.13, 0.34);
  const neck = capsule(0.07, 0.14, skin, 0.5, 0.045);
  neck.rotation.z = -1.25;
  const head = ball(0.105, skin, 0.63, 0.085);
  head.scale.set(1.2, 0.92, 0.92);
  const beak = mesh(new THREE.ConeGeometry(0.052, 0.09, 10).rotateZ(-Math.PI / 2), under, 0.766, 0.072, 0);
  const tail = mesh(new THREE.ConeGeometry(0.035, 0.12, 8).rotateZ(Math.PI / 2), skin, -0.51, -0.01, 0);
  // Her neck and all that is on the end of it, turning where it leaves the shell.
  const face = [neck, head, beak];
  for (const side of [-1, 1]) face.push(ball(0.022, black, 0.678, 0.117, side * 0.084), ball(0.0075, glint, 0.692, 0.127, side * 0.098));
  const craned = new THREE.Group();
  craned.name = 'turtle-head';
  for (const part of face) {
    part.position.x -= NECK.x;
    part.position.y -= NECK.y;
    craned.add(part);
  }
  body.add(mesh(shellGeometry(), shell), lip, plastron, craned, tail);

  const fore = paddle(0.56, 0.17);
  const hind = paddle(0.28, 0.12);
  const flippers = [
    { geometry: fore, x: 0.26, z: 0.27, rear: false },
    { geometry: hind, x: -0.34, z: 0.2, rear: true },
  ].flatMap(({ geometry, x, z, rear }) =>
    [-1, 1].map((side) => {
      const one = mesh(geometry, skin, x, -0.01, side * z);
      // Out to its side first, then swept in our plane.
      one.rotation.order = 'ZYX';
      body.add(one);
      return { one, side, rear };
    }),
  );

  // The net: cords both ways over the shell, loose ends trailing in the water and a few corks.
  const cord = lifted('#d8c696', 0.9, 0.32);
  const cork = lifted('#e0803a', 0.7, 0.4);
  const net = new THREE.Group();
  net.name = 'net';
  const over = (points: [number, number, number][]) => net.add(rope(points, 0.011, cord, 28));
  const arc = (part: number) => -0.2 + part * (Math.PI + 0.4);
  for (const z of [-0.27, -0.13, 0.02, 0.17, 0.3]) {
    const share = Math.sqrt(1 - (z / 0.42) ** 2);
    over(Array.from({ length: 13 }, (_, i) => [Math.cos(arc(i / 12)) * 0.53 * share, Math.sin(arc(i / 12)) * 0.34 * share, z]));
  }
  for (const x of [-0.32, -0.12, 0.08, 0.29]) {
    const share = Math.sqrt(1 - (x / 0.54) ** 2);
    over(Array.from({ length: 13 }, (_, i) => [x, Math.sin(arc(i / 12)) * 0.34 * share, Math.cos(arc(i / 12)) * 0.42 * share]));
  }
  over([[-0.46, 0.08, 0.12], [-0.64, -0.02, 0.18], [-0.8, -0.27, 0.12], [-0.86, -0.54, 0.16]]);
  over([[-0.48, 0.03, -0.06], [-0.7, -0.13, 0.04], [-0.98, -0.18, 0.1]]);
  net.add(ball(0.045, cork, 0.36, 0.05, 0.36), ball(0.045, cork, -0.18, 0.07, 0.4), ball(0.045, cork, -0.86, -0.55, 0.16));

  // It rides a little above its place, which the sea washes over.
  const afloat = new THREE.Group();
  afloat.position.y = RIDES;
  afloat.add(body, net);
  const root = new THREE.Group();
  root.name = 'turtle';
  root.add(afloat);
  const fadeBody = fading(body);
  const fadeNet = fading(net);
  const solids: THREE.Mesh[] = [];
  body.traverse((part) => {
    if (part instanceof THREE.Mesh) solids.push(part);
  });
  // Turned first, then leant over its own side, then nose up or down.
  root.rotation.order = 'YXZ';

  return {
    root,
    set(pose: Pose) {
      const at = pose.friends.turtle;
      root.visible = at.alpha > 0.01;
      if (!root.visible) return;
      root.position.set(at.x, at.y, at.z);
      const dry = drynessAt(at.x, at.z);
      const yaw = at.yaw - 0.25 * Math.cos(at.yaw);
      // On the sand she lies as it lies, along her and across.
      const slopeX = (homeHeight(at.x + LEANS.over, at.z) - homeHeight(at.x - LEANS.over, at.z)) / (2 * LEANS.over);
      const slopeZ = (homeHeight(at.x, at.z + LEANS.over) - homeHeight(at.x, at.z - LEANS.over)) / (2 * LEANS.over);
      const lean = (slope: number) => clamp(Math.atan(slope), -LEANS.most, LEANS.most) * dry;
      const bob = Math.sin(pose.time * 0.9) * 0.035 + 0.04;
      // Crawling, she rears a little with each heave.
      const heave = 0.03 + Math.sin(at.swim) * 0.03;
      root.rotation.set(-lean(slopeX * Math.sin(yaw) + slopeZ * Math.cos(yaw)), yaw, lerp(bob, heave, dry) + lean(slopeX * Math.cos(yaw) - slopeZ * Math.sin(yaw)));
      // Lifted to take what she is given, with a nod at each mouthful.
      craned.position.set(NECK.x + 0.05 * at.head, NECK.y, 0);
      craned.rotation.z = at.head * (0.65 + Math.sin(pose.time * 7) * 0.07);
      for (const { one, side, rear } of flippers) {
        const beat = at.swim + (rear ? 1.7 : 0);
        const stroke = Math.sin(beat);
        // In the water they paddle under her; on the sand they lie out flat, reach forward lifted and drag back along it.
        const under = rear ? 1.2 : 1.05 + Math.cos(at.swim) * 0.25;
        const flat = (rear ? 1.15 : 1.36) + Math.max(0, Math.cos(beat)) * 0.3;
        const swept = rear ? -1.15 + stroke * 0.25 : -0.6 + stroke * 0.6;
        const reach = rear ? -0.75 + stroke * 0.3 : -0.15 + stroke * 0.6;
        one.rotation.set(-side * lerp(under, flat, dry), side * reach * dry, swept * (1 - dry));
      }
      // A shadow to sit her on the sand. Not while she is part gone, when it would be darker than she is.
      const casts = dry > 0.5 && at.alpha > 0.99;
      for (const part of solids) part.castShadow = casts;
      fadeBody(at.alpha);
      fadeNet(at.alpha * at.net);
      // Cut, it slides off and sinks as it goes.
      net.position.y = -(1 - at.net) * 0.24;
      net.scale.setScalar(1 + (1 - at.net) * 0.15);
    },
  };
}

/** The skiff's planking: `s` from stern (-1) to bow (1), `t` from one gunwale (-1) under the keel to the other (1). */
function skiffPoint(s: number, t: number): THREE.Vector3 {
  const half = 0.46 * (1 - (s > 0 ? s ** 2.4 : 0.42 * Math.abs(s) ** 3));
  const top = 0.27 + 0.18 * Math.max(0, s) ** 3 + 0.05 * Math.max(0, -s) ** 2;
  const low = -0.2 + 0.24 * Math.max(0, (s - 0.5) / 0.5) ** 2;
  const around = (Math.abs(t) * Math.PI) / 2;
  const y = low + (top - low) * (1 - Math.cos(around)) ** 0.8;
  const rake = 0.14 * Math.max(0, s) ** 3 * ((y - low) / (top - low));
  return new THREE.Vector3(1.25 * s + rake, y, Math.sign(t) * half * Math.sin(around) ** 0.7);
}

function skiffGeometry(): THREE.BufferGeometry {
  const [stations, rings] = [26, 14];
  const points: number[] = [];
  const uvs: number[] = [];
  const faces: number[] = [];
  for (let i = 0; i <= stations; i += 1) {
    for (let j = 0; j <= rings; j += 1) {
      const t = -1 + (2 * j) / rings;
      points.push(...skiffPoint(-1 + (2 * i) / stations, t).toArray());
      uvs.push(i / stations, Math.abs(t));
    }
  }
  for (let i = 0; i < stations; i += 1) {
    for (let j = 0; j < rings; j += 1) {
      const a = i * (rings + 1) + j;
      const b = a + rings + 1;
      faces.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return geometry;
}

/** A fisherman sat in a skiff, its bow towards +x, under a lamp that may be out. The water is at y = 0. */
function makeFisher(colors: Palette, halo: THREE.Texture) {
  const hull = new THREE.Group();
  const outer = standard('#ffffff', { map: planks('#4a7470', 7, 41), roughness: 0.7, emissive: '#16302e', emissiveIntensity: 0.8 });
  const inner = standard('#ffffff', { map: planks('#7b6a52', 7, 43), roughness: 0.85, side: THREE.BackSide, emissive: '#241c12', emissiveIntensity: 0.8 });
  const timber = lifted('#8a6844', 0.6);
  const cord = lifted('#c6ac7a', 0.95);
  const skin = skiffGeometry();
  hull.add(mesh(skin, outer), mesh(skin, inner));
  for (const side of [-1, 1]) hull.add(rope(Array.from({ length: 15 }, (_, i) => skiffPoint(-1 + i / 7, side).toArray()), 0.035, timber, 40));
  const stern = new THREE.Shape();
  stern.moveTo(skiffPoint(-1, -1).z, skiffPoint(-1, -1).y);
  for (let i = -6; i <= 6; i += 1) stern.lineTo(skiffPoint(-1, i / 6).z, skiffPoint(-1, i / 6).y);
  const painted = lifted('#5d7f78', 0.8);
  painted.side = THREE.DoubleSide;
  const transom = mesh(new THREE.ShapeGeometry(stern), painted, skiffPoint(-1, 0).x, 0, 0);
  transom.rotation.y = -Math.PI / 2;
  hull.add(transom, box(0.24, 0.05, 0.82, timber, -0.5, 0.17, 0));

  // Him: in an oilskin and a sou'wester, grey bearded, on the thwart with a line out.
  const man = makePerson('fisher', colors, new THREE.Color('#c28a24'));
  man.wound?.stain.removeFromParent();
  man.wound?.cloth.removeFromParent();
  const sat: FigurePose = { ...figurePose(), ...rig.seated(0.1), lean: 0.12, armL: 0.55, elbowL: 0.8, armR: 0.7, elbowR: 0.75, x: -0.5, y: -0.56 };
  man.set(sat);
  const h = man.headSize;
  const oilskin = lifted('#dca833', 0.5, 0.22);
  oilskin.side = THREE.DoubleSide;
  const crown = mesh(new THREE.SphereGeometry(h * 1.13, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), oilskin, 0.004, h * 1.56, 0);
  crown.scale.set(1.05, 0.98, 1);
  const brim = mesh(new THREE.CylinderGeometry(h * 1.1, h * 1.8, h * 0.34, 22, 1, true), oilskin, -h * 0.06, h * 1.48, 0);
  brim.rotation.z = 0.16;
  man.head.add(crown, brim);
  hull.add(man.root);
  const hand = rig.armPoint('father', { x: sat.x, y: sat.y, z: sat.z, yaw: 0, roll: 0, joints: (joint) => sat[joint] }, 1);
  const tip: [number, number, number] = [1.2, 1.02, 0.85];
  hull.add(rope([[hand.x, hand.y, hand.z], [0.5, 0.86, 0.62], tip], 0.011, timber, 16), rope([tip, [1.33, 0.5, 0.87], [1.37, -0.12, 0.88]], 0.004, cord, 8));

  // A short mast with its sail furled, and the lamp hung from it just where the light is aimed.
  const spar = lifted('#6b4a30', 0.7);
  const furled = cylinder(0.05, 0.062, 0.7, lifted('#a89c82', 0.95, 0.12), 0.14, 0.68, 0, 10);
  hull.add(cylinder(0.028, 0.038, 1.75, spar, 0.14, 0.76, 0), box(0.19, 0.035, 0.035, spar, 0.06, 1.62, 0), furled);
  for (const y of [0.45, 0.68, 0.91]) hull.add(cylinder(0.066, 0.066, 0.022, cord, 0.14, y, 0, 10));
  // The lamp keeps its own fade: its glow goes with how brightly it burns.
  const lamp = new THREE.Group();
  lamp.position.set(0, RESCUE.height.fisher, 0);
  const brass = standard('#b98a3c', { roughness: 0.35, metalness: 0.75, emissive: '#5c3d0e', emissiveIntensity: 0.6 });
  const glass = new THREE.MeshBasicMaterial({ color: '#1d222b', toneMapped: false });
  const flame = mesh(new THREE.CylinderGeometry(0.06, 0.068, 0.13, 12), glass);
  flame.name = 'lamp-glass';
  lamp.add(cylinder(0.004, 0.004, 0.13, brass, 0, 0.15, 0, 5), mesh(new THREE.ConeGeometry(0.096, 0.07, 10), brass, 0, 0.098, 0), flame, cylinder(0.082, 0.072, 0.03, brass, 0, -0.08, 0, 10));
  for (let i = 0; i < 4; i += 1) {
    const angle = Math.PI / 4 + (i * Math.PI) / 2;
    lamp.add(cylinder(0.006, 0.006, 0.14, brass, Math.cos(angle) * 0.07, 0, Math.sin(angle) * 0.07, 5));
  }
  const near = glowSprite(halo, colors.warm, 0.75);
  const far = glowSprite(halo, colors.warm, 2.6);
  near.name = 'lamp-glow';
  lamp.add(near, far);
  hull.add(lamp);

  const root = new THREE.Group();
  root.name = 'fisher';
  root.add(hull);
  const fade = fading(hull);
  // His lamp, once lit, is on him and his boat: their own colours come up with it.
  const warmed = new Map<THREE.MeshStandardMaterial, number>();
  hull.traverse((part) => {
    const material = (part as THREE.Mesh).material;
    if (material instanceof THREE.MeshStandardMaterial && material !== brass) warmed.set(material, material.emissiveIntensity);
  });
  const out = new THREE.Color('#1d222b');

  return {
    root,
    set(pose: Pose) {
      const at = pose.friends.fisher;
      root.visible = at.alpha > 0.01;
      if (!root.visible) return;
      root.position.set(at.x, at.y, at.z);
      root.rotation.y = at.yaw - 0.14 * Math.cos(at.yaw);
      hull.rotation.z = Math.sin(pose.time * 1.3) * 0.025;
      fade(at.alpha);
      const lit = THREE.MathUtils.clamp(at.lamp, 0, 1);
      // Lit, he looks up at it.
      sat.nod = Math.sin(pose.time * 0.6) * 0.05 - 0.16 * lit;
      // Anxious while his lamp is out, delighted once it is lit.
      const face = (trait: keyof typeof rig.MOODS.happy) => THREE.MathUtils.lerp(rig.MOODS.worried[trait], rig.MOODS.happy[trait], lit);
      const eyes = { gazeX: 0.4 * Math.sin(pose.time * 0.41), gazeY: 0.2 * Math.sin(pose.time * 0.27) };
      man.set({ ...sat, ...eyes, brow: face('brow'), knit: face('knit'), smile: face('smile'), open: face('open'), lids: Math.max(face('lids'), rig.blinkAt(pose.time, 4)) });
      glass.color.copy(out).lerp(colors.lamp, lit);
      const flicker = 1 + 0.06 * Math.sin(pose.time * 17) + 0.04 * Math.sin(pose.time * 29);
      (near.material as THREE.SpriteMaterial).opacity = at.alpha * lit * 0.95;
      (far.material as THREE.SpriteMaterial).opacity = at.alpha * lit * 0.32 * flicker;
      for (const [material, own] of warmed) material.emissiveIntensity = own * (1 + 0.6 * lit) + 0.05 * lit;
    },
  };
}

export function makeFriends(colors: Palette, halo: THREE.Texture): FriendsModel {
  const friends = [makeDog(), makeTurtle(), makeFisher(colors, halo)];
  const root = new THREE.Group();
  root.add(...friends.map((friend) => friend.root));
  return {
    root,
    set(pose) {
      for (const friend of friends) friend.set(pose);
    },
  };
}
