/** What she takes up to dance: a white handkerchief in her right hand, and flowers in her hair. */
import * as THREE from 'three';
import type { Pose } from '../../../../lib/sea/pose';
import { mesh, standard } from './materials';
import type { PersonModel } from './person';

export interface DanceModel {
  set(pose: Pose): void;
}

export function makeDance(mother: PersonModel): DanceModel {
  // Cloth hanging by one corner from her fingers, its free end fluttering.
  const sheet = new THREE.PlaneGeometry(0.3, 0.3, 6, 6);
  sheet.rotateZ(Math.PI / 4);
  sheet.translate(0, -0.21, 0);
  const flat = sheet.attributes.position!.array.slice();
  const cloth = standard('#f4efe2', { side: THREE.DoubleSide, roughness: 0.9, emissive: '#f4efe2', emissiveIntensity: 0.16 });
  const kerchief = mesh(sheet, cloth);
  kerchief.frustumCulled = false;
  kerchief.scale.setScalar(0);
  mother.hands.right.add(kerchief);

  const h = mother.headSize;
  const blooms = new THREE.Group();
  const petal = new THREE.SphereGeometry(h * 0.11, 8, 6);
  petal.scale(1, 0.62, 0.62);
  petal.translate(h * 0.12, 0, 0);
  const heart = new THREE.SphereGeometry(h * 0.07, 8, 6);
  const gold = standard('#e8b23a', { emissive: '#e8b23a', emissiveIntensity: 0.3 });
  const shades = ['#d5483d', '#f1e9da', '#e0749a'].map((color) => standard(color, { emissive: color, emissiveIntensity: 0.22 }));
  // Over her right ear, the side we see as she comes, and across towards the other.
  for (const [index, [x, y, z]] of ([[0.3, 1.86, 0.72], [-0.05, 1.98, 0.7], [0.5, 1.95, 0.4], [-0.1, 2.08, 0.3], [0.3, 1.86, -0.72]] as const).entries()) {
    const flower = new THREE.Group();
    flower.position.set(x * h, y * h, z * h);
    for (let i = 0; i < 5; i += 1) {
      const one = mesh(petal, shades[index % shades.length]!);
      one.rotation.set((i * Math.PI * 2) / 5, 0, 0);
      one.rotateY(-Math.PI / 2 + 0.35);
      flower.add(one);
    }
    flower.add(mesh(heart, gold));
    flower.lookAt(flower.position.clone().multiplyScalar(2).sub(new THREE.Vector3(0, h, 0)));
    blooms.add(flower);
  }
  blooms.scale.setScalar(0);
  mother.head.add(blooms);

  return {
    set(pose) {
      const { kerchief: held, blooms: worn } = pose.props;
      kerchief.visible = held > 0.01;
      kerchief.scale.setScalar(Math.max(0.001, held));
      blooms.visible = worn > 0.01;
      blooms.scale.setScalar(Math.max(0.001, worn));
      if (!kerchief.visible) return;
      const position = sheet.attributes.position!;
      for (let i = 0; i < position.count; i += 1) {
        const [x, y] = [flat[i * 3]!, flat[i * 3 + 1]!];
        const free = Math.min(1, -y / 0.42);
        position.setXYZ(i, x * (1 - 0.3 * free * Math.abs(Math.sin(pose.time * 7))), y, Math.sin(pose.time * 9 + x * 14 + y * 9) * 0.07 * free);
      }
      position.needsUpdate = true;
      sheet.computeVertexNormals();
      // Flung up and out as her hand goes round above her head.
      kerchief.rotation.z = pose.mother.armR * 0.85 + Math.sin(pose.time * 6) * 0.25;
    },
  };
}
