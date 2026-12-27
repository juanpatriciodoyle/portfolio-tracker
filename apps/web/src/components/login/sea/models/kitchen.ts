/**
 * The room behind the wide window, with depth to it: plaster walls that darken into the corners, a little window on the
 * night, shelves of jars and plates, pans and peppers hung from a beam, the clay oven on its bricks at the back, and in
 * front the table where she folds the salteñas. In the house's own metres.
 */
import * as THREE from 'three';
import { smooth } from '../../../../lib/sea/math';
import { mesh, paint, standard } from './materials';
import { FLOOR } from './house';
import { surface, tiled } from './surfaces';
import { board, joiner } from './timber';

/** The far wall, and the two that close the room to either side. */
const BACK = -1.17;
const LEFT = 0.22;
const RIGHT = 1.945;

export interface Kitchen {
  root: THREE.Group;
  /** The salteñas, one by one, and the dough she kneads. */
  saltenas: THREE.Group[];
  dough: THREE.Mesh;
  /** The oven's mouth, which flares as she bakes, and the light of the room. */
  mouth: THREE.MeshStandardMaterial;
  light: THREE.PointLight;
}

/** A wall `wide` by `tall` facing +z, darker towards its edges, where no lamp reaches well. */
function wall(wide: number, tall: number): THREE.BufferGeometry {
  const geometry = new THREE.PlaneGeometry(wide, tall, 14, 16);
  const position = geometry.attributes.position!;
  const colours = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i += 1) {
    const side = smooth(0, 0.4, wide / 2 - Math.abs(position.getX(i)));
    const floor = smooth(0, 0.6, position.getY(i) + tall / 2);
    const roof = smooth(0, 0.45, tall / 2 - position.getY(i));
    colours.fill(0.34 + 0.72 * (0.3 + 0.7 * side) * (0.45 + 0.55 * floor) * (0.4 + 0.6 * roof), i * 3, i * 3 + 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  return tiled(geometry, 1.3);
}

/**
 * A salteña: a plump half moon standing on its flat side at the origin, its braided edge along the top. Each call makes
 * materials of its own, since what is in the house's tree is cut at the waterline and what is in the others' hands is not.
 */
export function makeSaltena(): THREE.Group {
  const crust = standard('#d8933c', { emissive: '#c07722', emissiveIntensity: 0.3, roughness: 0.6 });
  const braid = standard('#a9611f', { emissive: '#8a4a14', emissiveIntensity: 0.35, roughness: 0.6 });
  const folded = joiner();
  folded.add(crust, new THREE.SphereGeometry(0.075, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.05, 0.95, 0.62));
  folded.add(braid, new THREE.TorusGeometry(0.07, 0.015, 6, 16, Math.PI).translate(0, 0.005, 0));
  for (let k = 1; k < 6; k += 1) {
    const angle = (k / 6) * Math.PI;
    folded.add(braid, new THREE.SphereGeometry(0.018, 6, 6).translate(Math.cos(angle) * 0.072, Math.sin(angle) * 0.072 + 0.005, 0));
  }
  const out = new THREE.Group();
  folded.build(out);
  return out;
}

export function makeKitchen(random: () => number): Kitchen {
  const root = new THREE.Group();
  const join = joiner();
  const plaster = surface('plaster', '#a8754c', { vertexColors: true, shine: 0.34, roughness: 1 });
  const wood = surface('wood', '#6b4426', { vertexColors: true, shine: 0.14, roughness: 0.75 });
  const brick = surface('brick', '#8d5541', { vertexColors: true, shine: 0.14, roughness: 0.95 });
  const clay = surface('plaster', '#9a5b3d', { vertexColors: true, shine: 0.2, roughness: 1 });
  const crockery = standard('#ffffff', { vertexColors: true, roughness: 0.45, emissive: '#2c1a0e', emissiveIntensity: 0.6 });
  const copper = standard('#b87045', { metalness: 0.7, roughness: 0.34, emissive: '#4a2410', emissiveIntensity: 0.6 });
  const night = standard('#14203a', { emissive: '#2b4a80', emissiveIntensity: 0.7, roughness: 0.3 });

  const timber = (size: [number, number, number], at: [number, number, number], tint = 0.85 + random() * 0.3) => join.add(wood, board(random, size).translate(...at), tint);
  const pot = (material: THREE.Material, geometry: THREE.BufferGeometry, x: number, y: number, z: number, colour: string | number = 1) =>
    join.add(material, geometry.translate(x, y, z), typeof colour === 'string' ? new THREE.Color(colour) : colour);

  // The walls, and the hall behind the door.
  join.add(plaster, wall(RIGHT - LEFT, 2).translate((LEFT + RIGHT) / 2, FLOOR + 1.05, BACK));
  join.add(plaster, wall(0.55, 2).rotateY(Math.PI / 2).translate(LEFT, FLOOR + 1.05, BACK + 0.275), 0.85);
  join.add(plaster, wall(1.27, 2).rotateY(-Math.PI / 2).translate(RIGHT, FLOOR + 1.05, BACK + 0.635), 0.9);
  root.add(mesh(new THREE.PlaneGeometry(1.22, 1.6), standard('#3b2618', { emissive: '#5a3018', emissiveIntensity: 0.45 }), -0.39, FLOOR + 0.82, -0.72));
  timber([0.07, 2, 0.07], [LEFT, FLOOR + 1.05, BACK + 0.56], 0.6);

  // We look in from the right, and she stands in the middle: what is at the back goes mostly to the left.
  // A little window on the night.
  root.add(mesh(new THREE.PlaneGeometry(0.3, 0.34), night, 0.47, FLOOR + 1.4, BACK + 0.008));
  for (const [w, h, x, y] of [
    [0.37, 0.04, 0, 0.18],
    [0.4, 0.05, 0, -0.18],
    [0.04, 0.34, -0.165, 0],
    [0.04, 0.34, 0.165, 0],
    [0.018, 0.34, 0, 0],
    [0.3, 0.018, 0, 0],
  ] as const) {
    timber([w, h, 0.035], [0.47 + x, FLOOR + 1.4 + y, BACK + 0.022], 0.7);
  }

  // Jars with their lids on a shelf under it, and plates stood on edge on a higher one.
  timber([0.64, 0.035, 0.17], [0.56, FLOOR + 1.05, BACK + 0.085]);
  for (const [x, colour, tall] of [
    [0.32, '#7d8a6a', 0.14],
    [0.47, '#b5653c', 0.11],
    [0.62, '#c9b27a', 0.16],
    [0.78, '#4f6f8a', 0.12],
  ] as const) {
    const y = FLOOR + 1.068 + tall / 2;
    pot(crockery, new THREE.CylinderGeometry(0.052, 0.062, tall, 12), x, y, BACK + 0.09, colour);
    pot(crockery, new THREE.CylinderGeometry(0.036, 0.055, 0.025, 12), x, y + tall / 2 + 0.012, BACK + 0.09, '#a89c82');
  }
  timber([0.72, 0.035, 0.17], [1.32, FLOOR + 1.43, BACK + 0.085]);
  for (const x of [1.1, 1.32, 1.54]) {
    pot(crockery, new THREE.CylinderGeometry(0.095, 0.095, 0.014, 18).rotateX(Math.PI / 2 - 0.2), x, FLOOR + 1.542, BACK + 0.05, '#b4ac9a');
    pot(crockery, new THREE.TorusGeometry(0.07, 0.008, 6, 20).rotateX(-0.2), x, FLOOR + 1.542, BACK + 0.062, '#3f68a0');
  }

  // A beam across, hung with what a kitchen hangs: a ladle, a string of ají, garlic, a copper pan and a pot.
  timber([RIGHT - LEFT, 0.07, 0.07], [(LEFT + RIGHT) / 2, FLOOR + 1.77, -0.72], 0.6);
  const cord = (x: number, down: number) => pot(crockery, new THREE.CylinderGeometry(0.004, 0.004, down, 4), x, FLOOR + 1.74 - down / 2, -0.69, '#c9b27a');
  cord(0.58, 0.1);
  timber([0.016, 0.24, 0.016], [0.58, FLOOR + 1.52, -0.69], 1.2);
  pot(copper, new THREE.SphereGeometry(0.035, 10, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), 0.58, FLOOR + 1.39, -0.69);
  cord(0.76, 0.16);
  for (let i = 0; i < 12; i += 1) {
    const way = i % 2 ? 1 : -1;
    pot(crockery, new THREE.ConeGeometry(0.019, 0.09, 7).rotateZ(Math.PI + way * 0.55), 0.76 + way * 0.027, FLOOR + 1.62 - i * 0.022, -0.69, i % 5 ? '#b5301f' : '#d4641f');
  }
  cord(1.06, 0.1);
  for (let i = 0; i < 5; i += 1) pot(crockery, new THREE.SphereGeometry(0.03, 9, 7), 1.06 + (i % 2 ? 0.024 : -0.024), FLOOR + 1.66 - i * 0.033, -0.69, '#a89e8a');
  cord(1.3, 0.18);
  pot(copper, new THREE.CylinderGeometry(0.105, 0.09, 0.045, 20).rotateX(Math.PI / 2), 1.3, FLOOR + 1.34, -0.69);
  pot(copper, new THREE.TorusGeometry(0.1, 0.009, 6, 22), 1.3, FLOOR + 1.34, -0.665);
  pot(copper, new THREE.BoxGeometry(0.026, 0.12, 0.012), 1.3, FLOOR + 1.5, -0.69);
  cord(1.55, 0.2);
  pot(copper, new THREE.CylinderGeometry(0.066, 0.055, 0.11, 16), 1.55, FLOOR + 1.45, -0.69);
  pot(copper, new THREE.TorusGeometry(0.062, 0.006, 5, 16, Math.PI), 1.55, FLOOR + 1.505, -0.69);

  // The clay oven on its plinth of bricks, its pipe going up into the dark.
  const oven = { x: 1.34, z: BACK + 0.25 };
  pot(brick, tiled(new THREE.BoxGeometry(0.5, 0.82, 0.44), 1.1), oven.x, FLOOR + 0.44, oven.z);
  timber([0.54, 0.035, 0.48], [oven.x, FLOOR + 0.865, oven.z]);
  pot(clay, tiled(new THREE.SphereGeometry(0.235, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), 0.6), oven.x, FLOOR + 0.88, oven.z);
  pot(clay, tiled(new THREE.TorusGeometry(0.1, 0.028, 8, 18, Math.PI), 0.4), oven.x, FLOOR + 0.885, oven.z + 0.215, 0.7);
  pot(clay, tiled(new THREE.CylinderGeometry(0.04, 0.05, 0.6, 10), 0.6), oven.x + 0.02, FLOOR + 1.38, oven.z - 0.07, 0.6);
  const mouth = standard('#ffb257', { emissive: '#ff8a2a', emissiveIntensity: 1.6 });
  root.add(mesh(new THREE.CircleGeometry(0.092, 18, 0, Math.PI), mouth, oven.x, FLOOR + 0.885, oven.z + 0.232));

  // The table by the window, a striped aguayo over it.
  const tableTop = FLOOR + 0.8;
  timber([1.2, 0.05, 0.34], [1.1, tableTop, -0.04], 1);
  for (const x of [0.55, 1.65]) timber([0.05, tableTop - FLOOR - 0.045, 0.05], [x, (tableTop + FLOOR + 0.045) / 2, -0.04], 0.8);
  join.build(root);

  const aguayo = paint(256, 128, (context) => {
    // Bands of bright wool, with fine lines between, as they weave it.
    const bands = ['#c2303a', '#e8792b', '#d94f86', '#2f9d8f', '#3f7a3a', '#6d3f97', '#e0a52c', '#c2303a'];
    bands.forEach((color, index) => {
      context.fillStyle = color;
      context.fillRect(0, index * 16, 256, 16);
      context.fillStyle = index % 2 ? '#f2ead8' : '#1d1a22';
      context.fillRect(0, index * 16, 256, 2);
      if (index % 3 === 1) for (let x = 4; x < 256; x += 12) context.fillRect(x, index * 16 + 7, 5, 4);
    });
  });
  const cloth = standard('#ffffff', { map: aguayo, emissive: '#ffffff', emissiveMap: aguayo, emissiveIntensity: 0.22, side: THREE.DoubleSide, roughness: 1 });
  const laid = mesh(new THREE.PlaneGeometry(1.26, 0.36), cloth, 1.1, tableTop + 0.028, -0.04);
  laid.rotation.x = -Math.PI / 2;
  root.add(laid, mesh(new THREE.PlaneGeometry(1.26, 0.24), cloth, 1.1, tableTop - 0.09, 0.135));
  const dough = mesh(new THREE.SphereGeometry(0.11, 14, 10), standard('#e3d2ae', { emissive: '#e3d2ae', emissiveIntensity: 0.18 }), 1.12, tableTop + 0.075, -0.1);
  dough.scale.set(1.3, 0.55, 1);
  root.add(dough);

  // Folded once, and the rest made like it.
  const first = makeSaltena();
  const saltenas = [0.62, 0.79, 1.42, 1.56, 0.96].map((x, index) => {
    const one = index === 0 ? first : first.clone();
    one.position.set(x, tableTop + 0.035, 0.06);
    root.add(one);
    return one;
  });

  const light = new THREE.PointLight('#ffb968', 0, 4.5, 1.5);
  light.position.set(1.1, FLOOR + 1.75, -0.1);
  root.add(light);

  return { root, saltenas, dough, mouth, light };
}
