/**
 * The island: rock, a little pier, and the stone lighthouse with its glass lamp room, the ladder the father climbs and
 * the crank the twins turn. Lit, its beam falls on the water and sweeps towards home.
 */
import * as THREE from 'three';
import { ISLAND_ROCKS, islandHeight, restingAt } from '../../../../lib/sea/ground';
import { smooth } from '../../../../lib/sea/math';
import type { Pose } from '../../../../lib/sea/pose';
import { DECK, PLACES, ROCK } from '../../../../lib/sea/world';
import { blocks, boulder, box, caustics, cylinder, dice, glowSprite, grain, mesh, noise, planks, rope, standard, type Palette } from './materials';

const Z = -1.15;
const BASE = ROCK + 0.45;
const GALLERY = 8.15;
const LAMP = GALLERY + 0.75;

/** The island's own ground: turf where it is flat and dry, bare rock where it falls away to the sea bed. */
function ground(material: THREE.Material): THREE.Mesh {
  const geometry = new THREE.PlaneGeometry(34, 12.5, 250, 90);
  geometry.rotateX(-Math.PI / 2);
  const position = geometry.attributes.position!;
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i) + PLACES.pier + 11.5;
    const z = position.getZ(i) - 3.75;
    const roll = smooth(0.35, 1.4, z);
    const rough = x > PLACES.crank - 0.6 && x < PLACES.lighthouse + 4.3 && z > -2 && z < 0.4 ? 0.05 : 0.3;
    // Crags on the face that looks our way. They only ever stand proud of the ground the rocks rest on.
    const crags = Math.max(0, noise(x * 1.3, z * 2.6, 13) - 0.35) * 0.9 + Math.max(0, noise(x * 3.4, z * 6, 17) - 0.45) * 0.35;
    const y = islandHeight(x, z) + ((noise(x * 1.7, z * 1.7, 3) - 0.5) * rough * 1.6 + (noise(x * 5, z * 5, 9) - 0.5) * rough * 0.5) * (1 - roll) + crags * smooth(0.3, 0.75, z) * (1 - smooth(1.9, 2.4, z));
    // The face towards the glass is broken rock, not a smooth wall.
    const jut = roll * (1 - smooth(1.8, 2.5, z)) * (noise(x * 0.6, roll * 3, 5) - 0.5) * 0.25;
    position.setXYZ(i, x, y, z + jut);
  }
  geometry.computeVertexNormals();
  const normal = geometry.attributes.normal!;
  const shade = new Float32Array(position.count * 3);
  const turf = new THREE.Color('#5f6a52');
  const stone = new THREE.Color('#5b626c');
  for (let i = 0; i < position.count; i += 1) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const grassy = smooth(0.7, 0.93, normal.getY(i)) * smooth(0.5, 0.9, y);
    const speckle = (0.55 + noise(x * 1.4, y * 3.2, z * 1.4) * 0.9) * (0.82 + noise(x * 4, y * 4, z * 4) * 0.36);
    const deep = 1 - smooth(0.05, 2.2, -y) * 0.9;
    stone.clone().lerp(turf, grassy).multiplyScalar(speckle * deep).toArray(shade, i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(shade, 3));
  return mesh(geometry, material);
}

export interface IslandModel {
  root: THREE.Group;
  set(pose: Pose): void;
}

export function makeIsland(palette: Palette, halo: THREE.Texture): IslandModel {
  const root = new THREE.Group();
  const sea = { value: 0 };
  const rock = caustics(standard('#69717b', { map: grain('#c4c2bc', 22, 2200, [3, 2]), roughness: 1, vertexColors: true }), sea);
  // Flat faces, so it breaks like stone rather than drifting like snow.
  const earth = caustics(standard('#e6e6e6', { roughness: 1, vertexColors: true, flatShading: true }), sea);
  const stoneWall = standard('#ffffff', { map: blocks('#c9c3b6', 24, [3, 2]), roughness: 0.9 });
  const band = standard('#ffffff', { map: blocks('#8a5a4a', 26, [3, 0.4]), roughness: 0.85 });
  const wood = standard('#6d5338', { map: planks('#c2a380', 3, 27), roughness: 0.9 });
  const iron = standard('#2b3138', { metalness: 0.6, roughness: 0.5 });

  root.add(ground(earth));
  const random = dice(61);
  for (const each of ISLAND_ROCKS) {
    const lump = boulder(each.radius, Math.floor(random() * 900), rock, new THREE.Vector3(each.x, restingAt(each, islandHeight), each.z));
    lump.rotation.y = random() * 6;
    root.add(lump);
  }

  // The pier where the boat lies.
  for (let x = PLACES.pier - 0.15; x < PLACES.pier + 1.5; x += 0.3) root.add(box(0.27, 0.07, 1.2, wood, x, DECK - 0.03, 0.05));
  for (const x of [PLACES.pier - 0.05, PLACES.pier + 0.85]) for (const z of [-0.5, 0.6]) root.add(cylinder(0.075, 0.09, 2.6, wood, x, DECK - 1.25, z, 8));

  // The tower.
  const tower = new THREE.Group();
  tower.position.set(PLACES.lighthouse, 0, Z);
  root.add(tower);
  const radius = (y: number) => THREE.MathUtils.lerp(1.42, 0.98, (y - BASE) / (GALLERY - BASE));
  tower.add(cylinder(1.75, 1.95, 0.55, stoneWall, 0, ROCK + 0.22, 0, 28));
  tower.add(cylinder(0.98, 1.42, GALLERY - BASE, stoneWall, 0, (GALLERY + BASE) / 2, 0, 32));
  for (const y of [3.7, 6.2]) tower.add(cylinder(radius(y + 0.35) + 0.015, radius(y - 0.35) + 0.015, 0.7, band, 0, y, 0, 32));
  // Door and windows.
  const doorway = box(0.62, 1.15, 0.1, standard('#3c2a1d', { map: planks('#7a5636', 5, 29) }), 0.1, BASE + 0.55, radius(BASE + 0.5) - 0.03);
  tower.add(doorway, mesh(new THREE.TorusGeometry(0.33, 0.07, 8, 16, Math.PI), stoneWall, 0.1, BASE + 1.12, radius(BASE + 1.1) + 0.01));
  const warmPane = standard('#8a7a60', { emissive: '#ffb257', emissiveIntensity: 0 });
  for (const y of [4.6, 6.9]) tower.add(box(0.26, 0.46, 0.08, warmPane, 0.35, y, radius(y) - 0.035));

  // The gallery and its rail.
  tower.add(cylinder(1.38, 1.18, 0.22, stoneWall, 0, GALLERY, 0, 32));
  for (let i = 0; i < 22; i += 1) {
    const angle = (i / 22) * Math.PI * 2;
    tower.add(cylinder(0.018, 0.018, 0.62, iron, Math.cos(angle) * 1.3, GALLERY + 0.42, Math.sin(angle) * 1.3, 5));
  }
  tower.add(mesh(new THREE.TorusGeometry(1.3, 0.032, 6, 48).rotateX(Math.PI / 2), iron, 0, GALLERY + 0.74, 0));

  // The lamp room, its glass, its lamp and its roof.
  const glass = new THREE.MeshStandardMaterial({ color: '#9fc4d8', transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.4, depthWrite: false });
  const bulb = standard('#cdd4da', { emissive: palette.lamp, emissiveIntensity: 0.05, roughness: 0.25 });
  tower.add(mesh(new THREE.CylinderGeometry(0.78, 0.78, 1.1, 24, 1, true), glass, 0, GALLERY + 0.68, 0));
  for (let i = 0; i < 10; i += 1) {
    const angle = (i / 10) * Math.PI * 2;
    tower.add(cylinder(0.022, 0.022, 1.14, iron, Math.cos(angle) * 0.79, GALLERY + 0.68, Math.sin(angle) * 0.79, 5));
  }
  tower.add(cylinder(0.2, 0.3, 0.34, iron, 0, GALLERY + 0.3, 0, 12), mesh(new THREE.SphereGeometry(0.34, 20, 16), bulb, 0, LAMP, 0));
  const roof = standard('#5a2f2a', { metalness: 0.35, roughness: 0.55 });
  tower.add(cylinder(0.92, 0.92, 0.12, iron, 0, GALLERY + 1.3, 0, 24), mesh(new THREE.ConeGeometry(1.02, 0.85, 24), roof, 0, GALLERY + 1.78, 0));
  tower.add(mesh(new THREE.SphereGeometry(0.13, 12, 10), iron, 0, GALLERY + 2.24, 0), cylinder(0.012, 0.012, 0.45, iron, 0, GALLERY + 2.52, 0, 5));

  // The ladder up the front.
  const rail = (x: number): [number, number, number][] => [0, 0.25, 0.5, 0.75, 1].map((part) => {
    const y = ROCK + part * (GALLERY + 0.4 - ROCK);
    return [x, y, THREE.MathUtils.lerp(1.55, 1.02, part)];
  });
  root.add(rope(rail(PLACES.lighthouse - 1.17), 0.028, wood), rope(rail(PLACES.lighthouse - 0.73), 0.028, wood));
  for (let y = ROCK + 0.28; y < GALLERY + 0.3; y += 0.36) {
    const part = (y - ROCK) / (GALLERY + 0.4 - ROCK);
    root.add(cylinder(0.018, 0.018, 0.44, wood, PLACES.lighthouse - 0.95, y, THREE.MathUtils.lerp(1.55, 1.02, part), 5).rotateZ(Math.PI / 2));
  }

  // The crank that turns the works.
  const post = box(0.16, 0.72, 0.22, iron, PLACES.crank, ROCK + 0.36, -0.05);
  const wheel = new THREE.Group();
  wheel.position.set(PLACES.crank, ROCK + 0.72, 0.12);
  wheel.add(mesh(new THREE.TorusGeometry(0.33, 0.035, 8, 26), wood));
  for (let i = 0; i < 4; i += 1) {
    const spoke = box(0.62, 0.035, 0.035, wood);
    spoke.rotation.z = (i * Math.PI) / 4;
    wheel.add(spoke);
  }
  wheel.add(cylinder(0.035, 0.035, 0.2, wood, 0.31, 0, 0.1, 8).rotateX(Math.PI / 2));
  root.add(post, wheel);
  root.add(rope([[PLACES.crank, ROCK + 0.72, -0.1], [PLACES.crank + 0.6, ROCK + 0.45, -0.6], [PLACES.lighthouse - 0.9, BASE + 0.5, -0.9]], 0.02, iron));

  // Its light.
  const light = new THREE.PointLight(palette.lamp, 0, 34, 1.3);
  light.position.set(PLACES.lighthouse, LAMP, Z + 0.9);
  root.add(light);
  const shine = glowSprite(halo, palette.lamp, 3.4);
  const flare = glowSprite(halo, palette.lamp, 11);
  shine.position.set(PLACES.lighthouse, LAMP, Z + 0.85);
  flare.position.copy(shine.position);
  root.add(shine, flare);

  // The beam that sweeps the water on the way home, and the pool of light where it falls.
  const cone = new THREE.ConeGeometry(1, 1, 30, 1, true);
  cone.translate(0, -0.5, 0);
  cone.rotateZ(Math.PI / 2);
  const shaft = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { uPower: { value: 0 }, uColor: { value: palette.lamp.clone() } },
    vertexShader: `
      varying float vAlong; varying vec3 vNormal; varying vec3 vView;
      void main() {
        vAlong = position.x;
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        vView = -view.xyz; vNormal = normalMatrix * normal;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      uniform float uPower; uniform vec3 uColor;
      varying float vAlong; varying vec3 vNormal; varying vec3 vView;
      void main() {
        float facing = abs(dot(normalize(vNormal), normalize(vView)));
        float a = uPower * pow(facing, 1.4) * (1.0 - vAlong * 0.55) * 0.3;
        gl_FragColor = vec4(uColor, a);
      }`,
  });
  const sweep = new THREE.Mesh(cone, shaft);
  sweep.renderOrder = 7;
  sweep.frustumCulled = false;
  const pool = glowSprite(halo, palette.lamp, 5);
  pool.renderOrder = 9;
  root.add(sweep, pool);

  const from = new THREE.Vector3();
  const toward = new THREE.Vector3();
  const along = new THREE.Vector3(1, 0, 0);

  return {
    root,
    set(pose) {
      const { island } = pose;
      sea.value = pose.time % 600;
      root.position.z = island.z;
      wheel.rotation.z = -island.crank;
      const lit = island.lit;
      const beat = 0.94 + 0.06 * Math.sin(pose.time * 4);
      bulb.emissiveIntensity = 0.05 + 3 * lit;
      warmPane.emissiveIntensity = 0.9 * lit;
      light.intensity = 60 * lit * beat;
      (shine.material as THREE.SpriteMaterial).opacity = lit;
      (flare.material as THREE.SpriteMaterial).opacity = 0.28 * lit * beat;
      shine.visible = flare.visible = lit > 0.01;

      const power = island.glow * lit;
      sweep.visible = pool.visible = power > 0.01;
      // The pool of light falls on the water of the plane of play, wherever the island itself stands.
      from.set(PLACES.lighthouse, LAMP, Z);
      toward.set(island.beam, 0.15, -island.z).sub(from);
      const length = toward.length();
      sweep.position.copy(from);
      sweep.quaternion.setFromUnitVectors(along, toward.normalize());
      sweep.scale.set(length, 2.1, 2.1);
      shaft.uniforms.uPower!.value = power;
      pool.position.set(island.beam, 0.2, -island.z + 0.6);
      pool.scale.set(6.5, 2.2, 1);
      (pool.material as THREE.SpriteMaterial).opacity = 0.75 * power;
    },
  };
}
