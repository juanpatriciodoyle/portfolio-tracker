/** High tide: logs adrift, bark and end rings, and columns of jellyfish that glow as they rise. */
import * as THREE from 'three';
import type { Pose } from '../../../../lib/sea/pose';
import { waveHeight, waveSlope } from '../../../../lib/sea/water';
import { cylinder, dice, glowSprite, grain, mesh, paint, standard } from './materials';

export interface DriftModel {
  root: THREE.Group;
  set(pose: Pose): void;
}

/** The sawn end of a log, ring inside ring. */
function rings(): THREE.CanvasTexture {
  return paint(128, 128, (context) => {
    context.fillStyle = '#b08a5c';
    context.fillRect(0, 0, 128, 128);
    context.strokeStyle = 'rgba(84,56,30,0.7)';
    for (let r = 6; r < 60; r += 7) {
      context.lineWidth = 2;
      context.beginPath();
      context.arc(64, 64, r, 0, Math.PI * 2);
      context.stroke();
    }
    context.strokeStyle = 'rgba(60,40,22,0.8)';
    context.beginPath();
    context.moveTo(64, 64);
    context.lineTo(110, 78);
    context.stroke();
  });
}

const BELLS = 4;

export function makeDrift(halo: THREE.Texture): DriftModel {
  const root = new THREE.Group();
  const random = dice(67);
  const bark = standard('#8a6a4a', { map: grain('#bfa077', 71, 2400, [3, 1]), roughness: 0.45, emissive: '#4a3420', emissiveIntensity: 0.75 });
  const end = standard('#ffffff', { map: rings(), roughness: 0.8, emissive: '#8a6a42', emissiveIntensity: 0.55 });

  const logs = [0, 1, 2].map((index) => {
    const log = new THREE.Group();
    const spin = new THREE.Group();
    const trunk = cylinder(0.19, 0.21, 1.8 + index * 0.2, bark, 0, 0, 0, 12);
    trunk.rotation.z = Math.PI / 2;
    spin.add(trunk);
    for (const side of [-1, 1]) {
      const cap = mesh(new THREE.CircleGeometry(side < 0 ? 0.21 : 0.19, 16), end, side * (0.9 + index * 0.1 + 0.002), 0, 0);
      cap.rotation.y = (side * Math.PI) / 2;
      spin.add(cap);
    }
    for (let i = 0; i < 3; i += 1) {
      const stub = cylinder(0.03, 0.065, 0.28, bark, (random() - 0.5) * 1.3, 0.2, (random() - 0.5) * 0.16, 7);
      stub.rotation.set((random() - 0.5) * 0.8, 0, (random() - 0.5) * 1.1);
      spin.add(stub);
    }
    log.add(spin);
    log.rotation.y = 0.42 - index * 0.35;
    root.add(log);
    return { log, spin };
  });

  const bellShape = new THREE.SphereGeometry(0.27, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55);
  const jellies = [0, 1, 2].map((index) => {
    const column = new THREE.Group();
    const skin = new THREE.MeshStandardMaterial({ color: '#d7b8ff', emissive: '#7d4fe0', emissiveIntensity: 0.7, transparent: true, opacity: 0.6, roughness: 0.25, side: THREE.DoubleSide, depthWrite: false });
    const thread = new THREE.MeshBasicMaterial({ color: '#b794ff', transparent: true, opacity: 0.55, depthWrite: false });
    const bells = Array.from({ length: BELLS }, (_, k) => {
      const bell = new THREE.Group();
      const dome = mesh(bellShape, skin);
      bell.add(dome);
      const tails = Array.from({ length: 6 }, (_, t) => {
        const tail = new THREE.Group();
        const strand = cylinder(0.012, 0.003, 0.5 + random() * 0.2, thread, 0, -0.28, 0, 4);
        tail.add(strand);
        tail.position.set(Math.cos((t / 6) * Math.PI * 2) * 0.17, -0.02, Math.sin((t / 6) * Math.PI * 2) * 0.17);
        bell.add(tail);
        return tail;
      });
      const glow = glowSprite(halo, '#a978ff', 1.15);
      // Over the water, so it shows in the dark from far off.
      glow.renderOrder = 7;
      bell.add(glow);
      bell.position.set((random() - 0.5) * 0.55, 0, (random() - 0.5) * 0.5);
      bell.scale.setScalar(1 - k * 0.1);
      column.add(bell);
      return { bell, dome, tails, glow };
    });
    column.traverse((part) => {
      if (!(part instanceof THREE.Sprite)) part.renderOrder = 3 + index * 0.01;
    });
    root.add(column);
    return { column, bells, skin, thread };
  });

  return {
    root,
    set(pose) {
      const sea = pose.sea;
      logs.forEach(({ log, spin }, index) => {
        const { x, roll, alpha } = pose.weather.logs[index]!;
        log.visible = alpha > 0.01;
        if (!log.visible) return;
        const conditions = { ...sea, bore: sea.bore };
        log.position.set(x, waveHeight(x, 0.3, pose.time, conditions) - 0.03, 0.3);
        log.rotation.z = Math.atan(waveSlope(x, pose.time, conditions)) * 0.6;
        spin.rotation.x = roll;
        log.scale.setScalar(Math.max(0.001, alpha));
      });
      jellies.forEach(({ column, bells, skin, thread }, index) => {
        const { x, y, alpha, lit } = pose.weather.jellies[index]!;
        column.visible = alpha > 0.01;
        if (!column.visible) return;
        column.position.set(x, sea.tide, 0.25);
        skin.opacity = 0.6 * alpha;
        skin.emissiveIntensity = 0.7 + lit * 1.2;
        thread.opacity = 0.55 * alpha;
        bells.forEach(({ bell, dome, tails, glow }, k) => {
          const beat = pose.time * 3.2 + k * 1.7 + index;
          const pulse = Math.sin(beat);
          bell.position.y = y - 0.25 - k * 0.78 + Math.sin(beat - 1) * 0.07;
          bell.visible = bell.position.y > -5.9;
          dome.scale.set(1 - pulse * 0.1, 0.78 + pulse * 0.16, 1 - pulse * 0.1);
          tails.forEach((tail, t) => tail.rotation.set(Math.sin(beat - 1.5 + t) * 0.22, 0, Math.cos(beat - 1.8 + t) * 0.22));
          (glow.material as THREE.SpriteMaterial).opacity = alpha * (0.2 + lit * 0.2 + pulse * 0.05);
        });
      });
    },
  };
}
