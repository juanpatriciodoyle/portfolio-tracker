/**
 * A planked boat with a cloth sail, ropes and the lantern that keeps them alive. Its own metres: x towards the bow, the
 * water at y = 0, +z to starboard.
 */
import * as THREE from 'three';
import { halfBeam, sheer, skin as hullSkin } from '../../../../lib/sea/hull';
import type { Pose } from '../../../../lib/sea/pose';
import { armPoint } from '../../../../lib/sea/rig';
import { box, canvasCloth, cylinder, glowSprite, mesh, planks, rope, standard, type Palette } from './materials';

const STATIONS = 34;
const RINGS = 16;

/** A point of the hull, as the drawing needs it. */
const skin = (s: number, t: number): THREE.Vector3 => new THREE.Vector3(...hullSkin(s, t));

function hullGeometry(): THREE.BufferGeometry {
  const points: number[] = [];
  const uvs: number[] = [];
  const faces: number[] = [];
  for (let i = 0; i <= STATIONS; i += 1) {
    const s = -1 + (2 * i) / STATIONS;
    for (let j = 0; j <= RINGS; j += 1) {
      const t = -1 + (2 * j) / RINGS;
      points.push(...skin(s, t).toArray());
      uvs.push((i / STATIONS) * 1.6, Math.abs(t));
    }
  }
  for (let i = 0; i < STATIONS; i += 1) {
    for (let j = 0; j < RINGS; j += 1) {
      const a = i * (RINGS + 1) + j;
      const b = a + RINGS + 1;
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

/** A sail as a grid between corners, filled by the wind along z. */
function sailGrid(columns: number, rows: number) {
  const geometry = new THREE.PlaneGeometry(1, 1, columns, rows);
  const base = geometry.attributes.uv!.array.slice();
  const position = geometry.attributes.position!;
  return {
    geometry,
    shape(at: (u: number, v: number, out: THREE.Vector3) => void) {
      const out = new THREE.Vector3();
      for (let i = 0; i < position.count; i += 1) {
        at(base[i * 2]!, base[i * 2 + 1]!, out);
        position.setXYZ(i, out.x, out.y, out.z);
      }
      position.needsUpdate = true;
      geometry.computeVertexNormals();
    },
  };
}

export interface BoatModel {
  root: THREE.Group;
  /** The light beam and its lamp live in the world, not in the boat. */
  beam: THREE.Group;
  set(pose: Pose): void;
}

const MAST = 0.16;
const BOOM_Y = 1.22;
const MAST_TOP = 3.55;
export const LANTERN_AT = { x: 0.46, y: 2.55, z: 0.2 } as const;

export function makeBoat(palette: Palette, halo: THREE.Texture): BoatModel {
  const root = new THREE.Group();
  const outer = standard('#ffffff', { map: planks('#7a4a2b', 9, 3), roughness: 0.68, side: THREE.FrontSide });
  const inner = standard('#ffffff', { map: planks('#8d6440', 11, 7), roughness: 0.85, side: THREE.BackSide });
  const dark = standard('#4a2a17', { roughness: 0.6 });
  const spar = standard('#6b4426', { roughness: 0.55 });
  const line = standard('#b59a6a', { roughness: 0.95, emissive: '#b59a6a', emissiveIntensity: 0.08 });
  const hull = hullGeometry();
  root.add(mesh(hull, outer), mesh(hull, inner));

  // Gunwales, the stem and the transom.
  for (const side of [-1, 1]) {
    const rail: [number, number, number][] = [];
    const strake: [number, number, number][] = [];
    for (let i = 0; i <= 18; i += 1) {
      const s = -1 + (2 * i) / 18;
      rail.push(skin(s, side).toArray());
      strake.push(skin(s, side * 0.62).toArray().map((v, axis) => (axis === 2 ? v * 1.015 : v)) as [number, number, number]);
    }
    root.add(rope(rail, 0.062, dark, 60), rope(strake, 0.022, dark, 60));
  }
  const stem: [number, number, number][] = [];
  for (let i = 0; i <= 8; i += 1) stem.push(skin(1, i / 8).toArray());
  stem.push([skin(1, 1).x + 0.04, sheer(1) + 0.2, 0]);
  root.add(rope(stem, 0.055, dark));
  const transom = new THREE.Shape();
  transom.moveTo(skin(-1, -1).z, skin(-1, -1).y);
  for (let i = -8; i <= 8; i += 1) transom.lineTo(skin(-1, i / 8).z, skin(-1, i / 8).y);
  const stern = mesh(new THREE.ShapeGeometry(transom), standard('#ffffff', { map: planks('#6e4227', 5, 11, [0.8, 1]), side: THREE.DoubleSide }), -2.25, 0, 0);
  stern.rotation.y = -Math.PI / 2;
  root.add(stern);
  // A rudder behind.
  root.add(box(0.07, 0.75, 0.05, dark, -2.34, -0.1, 0), box(0.5, 0.05, 0.05, spar, -2.1, 0.55, 0));

  // Floor boards and thwarts.
  const floor = standard('#ffffff', { map: planks('#6d4d31', 8, 5, [1.4, 0.6]) });
  root.add(box(3.4, 0.05, 1.15, floor, -0.15, -0.16, 0));
  for (const [x, wide] of [
    [-1.42, 1.3],
    [1.02, 1.36],
  ] as const) {
    root.add(box(0.34, 0.07, wide, spar, x, 0.36, 0));
  }

  // Mast, boom and the arm the lantern hangs from.
  root.add(cylinder(0.038, 0.062, MAST_TOP + 0.15, spar, MAST, (MAST_TOP - 0.15) / 2, 0));
  const boom = cylinder(0.035, 0.042, 2.05, spar, MAST - 1.02, BOOM_Y, 0);
  boom.rotation.z = Math.PI / 2;
  root.add(boom);
  root.add(rope([[MAST, 2.72, 0], [MAST + 0.16, 2.68, 0.1], [LANTERN_AT.x, LANTERN_AT.y, LANTERN_AT.z]], 0.018, dark, 8));

  // Standing rigging.
  const head: [number, number, number] = [MAST, MAST_TOP, 0];
  root.add(rope([head, [2.55, sheer(1) + 0.14, 0]], 0.012, line, 2));
  root.add(rope([head, [-2.22, sheer(-1) + 0.02, 0]], 0.012, line, 2));
  for (const side of [-1, 1]) root.add(rope([head, [-0.12, sheer(0) + 0.02, side * halfBeam(0)]], 0.011, line, 2));
  root.add(rope([[MAST - 2, BOOM_Y, 0], [MAST - 2.12, 0.86, 0.02], [-2.18, sheer(-1), 0.05]], 0.011, line, 10));
  // A coil of rope and a crate on the floor.
  const coil = mesh(new THREE.TorusGeometry(0.16, 0.035, 8, 20), line, 1.55, -0.09, 0.1);
  coil.rotation.x = Math.PI / 2;
  root.add(coil, box(0.34, 0.24, 0.34, standard('#ffffff', { map: planks('#73502f', 3, 9) }), -0.75, -0.02, -0.3));

  const canvasMap = canvasCloth(2);
  const canvas = standard('#ffffff', { map: canvasMap, roughness: 0.92, side: THREE.DoubleSide, emissive: '#ffffff', emissiveMap: canvasMap, emissiveIntensity: 0.07 });
  const main = sailGrid(16, 20);
  const jib = sailGrid(10, 14);
  const tack = new THREE.Vector3(2.38, sheer(1) + 0.22, 0);
  const clew = new THREE.Vector3(0.62, 1.05, 0);
  const masthead = new THREE.Vector3(MAST + 0.08, MAST_TOP - 0.28, 0);
  const furl = cylinder(0.085, 0.085, 1.8, canvas, MAST - 0.98, BOOM_Y + 0.08, 0);
  furl.rotation.z = Math.PI / 2;
  root.add(mesh(main.geometry, canvas), mesh(jib.geometry, canvas), furl);

  const pennantShape = new THREE.PlaneGeometry(0.62, 0.2, 10, 1);
  const pennantBase = pennantShape.attributes.position!.array.slice();
  const pennant = mesh(pennantShape, standard(palette.amber, { side: THREE.DoubleSide, emissive: palette.amber, emissiveIntensity: 0.22 }), MAST, MAST_TOP + 0.06, 0);
  root.add(pennant);

  // The lantern: a brass frame round a glass with a flame in it.
  const lantern = new THREE.Group();
  lantern.position.set(LANTERN_AT.x, LANTERN_AT.y, LANTERN_AT.z);
  const brass = standard('#b98a3c', { roughness: 0.35, metalness: 0.75, emissive: '#5c3d0e', emissiveIntensity: 0.5 });
  const glass = new THREE.MeshBasicMaterial({ color: palette.lamp, transparent: true, opacity: 0.92, toneMapped: false });
  const hook = mesh(new THREE.TorusGeometry(0.035, 0.008, 6, 12), brass, 0, -0.03, 0);
  const roof = mesh(new THREE.ConeGeometry(0.13, 0.09, 8), brass, 0, -0.1, 0);
  const flame = mesh(new THREE.CylinderGeometry(0.078, 0.092, 0.19, 10), glass, 0, -0.24, 0);
  const floorplate = cylinder(0.11, 0.095, 0.045, brass, 0, -0.355, 0, 8);
  lantern.add(hook, roof, flame, floorplate);
  for (let i = 0; i < 4; i += 1) {
    const angle = Math.PI / 4 + (i * Math.PI) / 2;
    lantern.add(cylinder(0.008, 0.008, 0.21, brass, Math.cos(angle) * 0.095, -0.24, Math.sin(angle) * 0.095, 5));
  }
  const near = glowSprite(halo, palette.warm, 1.05);
  near.position.y = -0.24;
  const far = glowSprite(halo, palette.warm, 4.2);
  far.position.y = -0.24;
  const light = new THREE.PointLight(palette.warm, 12, 13, 1.5);
  light.position.y = -0.24;
  lantern.add(near, far, light);
  root.add(lantern);

  // The beam they drive the creatures back with.
  const beam = new THREE.Group();
  const reach = 9.5;
  const cone = new THREE.ConeGeometry(reach * Math.tan(0.3), reach, 36, 12, true);
  cone.translate(0, -reach / 2, 0);
  cone.rotateZ(Math.PI / 2);
  const shaft = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { uPower: { value: 0 }, uColor: { value: palette.lamp.clone() }, uTime: { value: 0 }, uReach: { value: reach } },
    vertexShader: `
      varying vec3 vLocal; varying vec3 vNormal; varying vec3 vView;
      void main() {
        vLocal = position;
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        vView = -view.xyz;
        vNormal = normalMatrix * normal;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      uniform float uPower, uTime, uReach; uniform vec3 uColor;
      varying vec3 vLocal; varying vec3 vNormal; varying vec3 vView;
      void main() {
        float along = clamp(vLocal.x / uReach, 0.0, 1.0);
        float facing = abs(dot(normalize(vNormal), normalize(vView)));
        float streak = 0.85 + 0.15 * sin(atan(vLocal.y, vLocal.z) * 9.0 + uTime * 2.0);
        float a = uPower * pow(1.0 - along, 1.25) * pow(facing, 1.6) * streak * 0.34;
        gl_FragColor = vec4(uColor, a);
      }`,
  });
  const rays = new THREE.Mesh(cone, shaft);
  rays.renderOrder = 7;
  const spot = new THREE.SpotLight(palette.lamp, 0, 15, 0.36, 0.7, 1.1);
  spot.target.position.set(1, 0, 0);
  beam.add(rays, spot, spot.target);

  return {
    root,
    beam,
    set(pose) {
      const { boat } = pose;
      root.position.set(boat.x, boat.y, 0);
      root.rotation.set(boat.roll, boat.yaw, boat.tilt, 'ZYX');

      const full = boat.billow;
      const up = THREE.MathUtils.clamp(boat.sail, 0.02, 1.05);
      const flutter = pose.time * 6.5;
      // The canvas always fills away from us, so that nobody is hidden behind it; turning, it swings across.
      const away = -Math.cos(boat.yaw);
      main.shape((u, v, out) => {
        const height = 2.2 * up;
        const chord = 1.9 * (1 - v) + 0.04 * v;
        const belly = Math.sin(Math.PI * Math.min(1, u * 1.04)) * Math.sin(Math.PI * (0.1 + 0.8 * v));
        out.set(MAST - 0.04 - u * chord, BOOM_Y + 0.04 + v * height, away * (0.16 + full * 0.42 * belly * up) + Math.sin(flutter + u * 9 + v * 4) * 0.012 * u);
      });
      jib.shape((u, v, out) => {
        out.copy(tack).lerp(clew, u).lerp(masthead, v * up);
        out.z += away * (0.14 + full * 0.3 * Math.sin(Math.PI * u) * (1 - v) * up) + Math.sin(flutter * 1.2 + v * 6) * 0.01 * u;
      });
      furl.visible = up < 0.98;
      furl.scale.set(1, 1, 1);
      furl.scale.x = furl.scale.z = THREE.MathUtils.clamp((1 - up) * 1.3, 0.05, 1);

      const positions = pennantShape.attributes.position!;
      for (let i = 0; i < positions.count; i += 1) {
        const x = pennantBase[i * 3]!;
        const y = pennantBase[i * 3 + 1]!;
        const out = (x + 0.31) / 0.62;
        positions.setXYZ(i, -(x + 0.31), y * (1 - out * 0.85), Math.sin(pose.time * 7 - out * 7) * 0.07 * out);
      }
      positions.needsUpdate = true;

      lantern.rotation.z = boat.swing - boat.tilt;
      const flicker = 1 + 0.06 * Math.sin(pose.time * 17) + 0.04 * Math.sin(pose.time * 31);
      const lit = boat.glow;
      glass.color.copy(palette.lamp).multiplyScalar(0.12 + 0.88 * Math.min(1, lit));
      light.intensity = 13 * lit * flicker;
      (near.material as THREE.SpriteMaterial).opacity = Math.min(1, lit) * 0.9;
      (far.material as THREE.SpriteMaterial).opacity = Math.min(1, lit) * 0.24 * flicker;

      // The beam leaves from the lantern wherever the boat has put it; under the water, from the torch in his hand.
      root.updateMatrixWorld();
      const torch = pose.gear.torch > 0.01;
      const power = torch ? pose.gear.torch : boat.beam;
      if (torch) {
        const dad = pose.father;
        const hand = armPoint('father', { x: dad.x, y: dad.y, z: dad.z, yaw: dad.yaw, roll: dad.roll, joints: (joint) => dad[joint] }, 1);
        beam.position.set(hand.x, hand.y, hand.z);
      } else {
        lantern.localToWorld(beam.position.set(0, -0.24, 0));
      }
      beam.rotation.z = boat.aim;
      beam.scale.setScalar(torch ? 0.62 : 1);
      shaft.uniforms.uPower!.value = power;
      shaft.uniforms.uTime!.value = pose.time;
      rays.visible = power > 0.005;
      spot.intensity = 28 * power;
    },
  };
}
