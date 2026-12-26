/**
 * The island: rock, a little pier, the lighthouse (see `tower.ts`) and the crank the twins turn. Lit, its beam falls on
 * the water and sweeps towards home.
 */
import * as THREE from 'three';
import { ISLAND_ROCKS, islandHeight, restingAt } from '../../../../lib/sea/ground';
import { lerp, smooth } from '../../../../lib/sea/math';
import type { Pose } from '../../../../lib/sea/pose';
import { LAMP_HEIGHT, TOWER } from '../../../../lib/sea/tower';
import { DECK, PLACES, ROCK } from '../../../../lib/sea/world';
import { boulder, box, caustics, cylinder, dice, glowSprite, grain, mesh, noise, planks, rope, standard, type Palette } from './materials';
import { makeTower } from './tower';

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

  // The tower, which opens up to be climbed.
  const tower = makeTower(palette, halo);
  root.add(tower.root);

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
  root.add(rope([[PLACES.crank, ROCK + 0.72, -0.1], [PLACES.crank + 0.6, ROCK + 0.45, -0.6], [PLACES.lighthouse - 0.9, TOWER.base + 0.5, -0.9]], 0.02, iron));

  // Its light. Before the lamp is lit it is the lantern's in the tower, so there is never one light more to reckon with.
  const light = new THREE.PointLight(palette.lamp, 0, 34, 1.3);
  root.add(light);
  const lampAt = new THREE.Vector3(PLACES.lighthouse, LAMP_HEIGHT, TOWER.z + 0.9);
  const shine = glowSprite(halo, palette.lamp, 3.4);
  const flare = glowSprite(halo, palette.lamp, 11);
  shine.position.set(PLACES.lighthouse, LAMP_HEIGHT, TOWER.z + 0.85);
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
      const { island, tower: inner } = pose;
      tower.set(pose);
      sea.value = pose.time % 600;
      root.position.z = island.z;
      wheel.rotation.z = -island.crank;
      const lit = island.lit;
      const beat = 0.94 + 0.06 * Math.sin(pose.time * 4);
      // The light climbs from his hand to the lamp as the lamp takes. It burns low while the tower stands open, and
      // while he is up beside it, or it would turn him white.
      const near = Math.max(inner.cut, smooth(TOWER.gallery - 2, TOWER.gallery - 0.3, pose.father.y));
      const full = 1 - 0.85 * near;
      const held = 3.2 * inner.lantern.shown * (1 - lit);
      light.intensity = 60 * lit * beat * full + held;
      const risen = smooth(0, 1, lit);
      light.position.set(lerp(inner.lantern.x, lampAt.x, risen), lerp(inner.lantern.y + 0.1, lampAt.y, risen), lerp(inner.lantern.z - island.z + 0.25, lampAt.z, risen));
      (shine.material as THREE.SpriteMaterial).opacity = lit * (1 - 0.65 * near);
      (flare.material as THREE.SpriteMaterial).opacity = 0.28 * lit * beat * (1 - 0.65 * near);
      shine.visible = flare.visible = lit > 0.01;

      const power = island.glow * lit;
      sweep.visible = pool.visible = power > 0.01;
      // The pool of light falls on the water of the plane of play, wherever the island itself stands.
      from.set(PLACES.lighthouse, LAMP_HEIGHT, TOWER.z);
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
