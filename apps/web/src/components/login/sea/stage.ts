/**
 * The whole scene: renderer, camera, lights and models. It draws whatever picture it is handed and decides nothing.
 */
import * as THREE from 'three';
import { distanceOf, FOV, type View } from '../../../lib/sea/camera';
import { lerp, smooth } from '../../../lib/sea/math';
import type { Pose } from '../../../lib/sea/pose';
import { hipHeight } from '../../../lib/sea/rig';
import { waveHeight } from '../../../lib/sea/water';
import { PLACES, type SeaEvent } from '../../../lib/sea/world';
import { makeBoat } from './models/boat';
import { makeDiver } from './models/diver';
import { makeDrift } from './models/drift';
import { makeFx } from './models/fx';
import { makeHome } from './models/home';
import { makeIce } from './models/ice';
import { makeIsland } from './models/island';
import { halo as haloTexture, palette as readPalette } from './models/materials';
import { makeMate } from './models/mate';
import { makeOrca } from './models/orca';
import { makePaper } from './models/paper';
import { makePerson } from './models/person';
import { makeLowTide } from './models/reef';
import { makeRing } from './models/ring';
import { makeSeaBed } from './models/seabed';
import { makeShark } from './models/shark';
import { makeSpout } from './models/spout';
import { makeSquid } from './models/squid';
import { makeStar } from './models/star';
import { makeFall } from './models/weather';
import { makePorthole } from './porthole';
import { makeSky } from './sky';
import { LAMPS, makeWater, type Lamp } from './water';

/** Which of the game's marks to show: the lantern's charge, or under the water the air left in the tank (0 to 1). */
export interface Marks {
  charge: boolean;
  air: number | null;
}

export interface Stage {
  /** The canvas and the view in CSS pixels. */
  resize(view: View): void;
  /** False while the scene is still being built. */
  draw(pose: Pose, view: View, seconds: number, marks: Marks): boolean;
  burst(events: readonly SeaEvent[]): void;
  /** 0 draws everything; each step up gives up a little sharpness, then the reflections. */
  quality(level: number): void;
  dispose(): void;
}

/** Never more than one and a half device pixels for a CSS pixel: past that the eye gains nothing and the frame rate drops. */
const SHARPEST = [1.5, 1.2, 1] as const;

/** A small sky for wet things to reflect. */
function surroundings(renderer: THREE.WebGLRenderer): THREE.Texture {
  const scene = new THREE.Scene();
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(10, 24, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: 'varying vec3 vAt; void main() { vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        varying vec3 vAt;
        void main() {
          float up = normalize(vAt).y;
          vec3 col = mix(vec3(0.02, 0.035, 0.06), vec3(0.28, 0.4, 0.62), smoothstep(-0.1, 0.25, up));
          col = mix(col, vec3(0.08, 0.13, 0.25), smoothstep(0.25, 0.9, up));
          col += vec3(0.9, 0.95, 1.0) * pow(max(dot(normalize(vAt), normalize(vec3(0.5, 0.55, 0.4))), 0.0), 60.0) * 1.6;
          gl_FragColor = vec4(col, 1.0);
        }`,
    }),
  );
  scene.add(dome);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const out = pmrem.fromScene(scene, 0.03).texture;
  pmrem.dispose();
  return out;
}

export function createStage(canvas: HTMLCanvasElement): Stage {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  const colors = readPalette();
  const halo = haloTexture();

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#16263f', 60, 420);
  scene.environment = surroundings(renderer);
  scene.environmentIntensity = 0.45;
  const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 1200);

  const sky = makeSky();
  const water = makeWater();
  const boat = makeBoat(colors, halo);
  const father = makePerson('father', colors, colors.shirt);
  const twinA = makePerson('twin', colors, colors.green);
  const twinB = makePerson('twin', colors, colors.amber);
  const sharks = [makeShark(halo), makeShark(halo)];
  const home = makeHome(colors, halo);
  const island = makeIsland(colors, halo);
  const seabed = makeSeaBed();
  const star = makeStar(halo);
  const mate = makeMate();
  const fx = makeFx(colors.blood);
  const lowTide = makeLowTide();
  const drift = makeDrift(halo);
  const orca = makeOrca();
  const spout = makeSpout(halo);
  const squid = makeSquid(halo);
  const fall = makeFall();
  const paper = makePaper(halo);
  const gear = makeDiver(father, boat.root);
  const ice = makeIce(father, twinA, twinB, home.mother);
  const porthole = makePorthole();
  // The water is murky: of a shore that stands far off, nothing under the surface can be seen.
  renderer.localClippingEnabled = true;
  const sunk: THREE.Plane[] = [];
  const clipped = (root: THREE.Object3D) => {
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 40);
    sunk.push(plane);
    root.traverse((part) => {
      for (const material of [(part as THREE.Mesh).material].flat()) if (material) material.clippingPlanes = [plane];
    });
    return (z: number) => {
      plane.constant = lerp(40, 0.04, smooth(0.6, 6, -z));
    };
  };
  const sinkHome = clipped(home.root);
  const sinkIsland = clipped(island.root);
  // The mirrored picture in the water is drawn with what lies under the surface cut away. The plane is there always, out
  // of the way, or every shader would be rebuilt twice a frame.
  const surface = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1000);
  renderer.clippingPlanes = [surface];
  const mirror = new THREE.WebGLRenderTarget(2, 2);

  // Blankets for the way home, round each of them.
  const wool = new THREE.MeshStandardMaterial({ color: '#9a6a45', roughness: 1, emissive: '#9a6a45', emissiveIntensity: 0.14, side: THREE.DoubleSide });
  const shawls = [father, twinA, twinB].map((who, index) => {
    const small = index > 0 ? 0.68 : 1;
    const cape = new THREE.Mesh(new THREE.LatheGeometry([new THREE.Vector2(0.32, -0.02), new THREE.Vector2(0.27, 0.3), new THREE.Vector2(0.21, 0.5), new THREE.Vector2(0.1, 0.6)], 18, Math.PI * 0.82, Math.PI * 1.36), wool);
    cape.scale.setScalar(0);
    cape.userData.size = small;
    who.chest.add(cape);
    return cape;
  });

  // Moonlight from high on the right, and the faint glow of the night all round.
  const air = new THREE.HemisphereLight('#8fabdd', '#1d150e', 0.95);
  const moon = new THREE.DirectionalLight('#aec4ff', 1.5);
  moon.position.set(14, 18, 9);
  const rim = new THREE.DirectionalLight('#7fa0e0', 0.8);
  rim.position.set(-10, 8, -12);

  const chargeRing = makeRing();
  const warm = new THREE.Color('#ffc374');
  const cold = new THREE.Color('#7f9cc4');
  const breath = new THREE.Color('#7fd8ff');
  const warning = new THREE.Color('#ff7a5c');
  const tint = new THREE.Color();
  const spot = new THREE.Vector3();

  // The fade between one night and the next.
  const veil = new THREE.Mesh(
    sky.mesh.geometry,
    new THREE.ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: { uDark: { value: 0 } },
      vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'uniform float uDark; void main() { gl_FragColor = vec4(0.008, 0.016, 0.035, uDark); }',
    }),
  );
  veil.frustumCulled = false;
  veil.renderOrder = 100;

  scene.add(chargeRing.mesh, veil, sky.mesh, water.root, seabed.root, boat.root, boat.beam, father.root, twinA.root, twinB.root, ...sharks.map((shark) => shark.root), home.root, island.root, star.root, mate.root, fx.root, air, moon, moon.target, rim);
  scene.add(lowTide.root, drift.root, orca.root, spout.root, squid.root, fall.root, paper.root, gear.root, ice.root, porthole.mesh);
  /** Under the sea or far out on it: nothing her window on the shore can see. None holds a light, whose going would rebuild shaders. */
  const offshore = [seabed.root, lowTide.root, drift.root, orca.root, spout.root, squid.root, gear.root];
  /** What the water does not mirror. */
  const unmirrored = [sky.mesh, water.root, seabed.root, fx.root, veil, chargeRing.mesh, boat.beam, lowTide.root, drift.root, orca.root, fall.root, porthole.mesh, ...sharks.map((shark) => shark.root)];

  // Every shader is built now, for the screen and for the mirrored picture, without holding up the page: compiling one
  // the first time a shark appears would stall the night. Nothing is drawn until they are ready.
  let ready = false;
  let gone = false;
  renderer.setRenderTarget(mirror);
  const mirrorBuilt = renderer.compileAsync(scene, camera);
  renderer.setRenderTarget(null);
  void Promise.all([mirrorBuilt, renderer.compileAsync(scene, camera)])
    // Should building them ahead fail, they are built as they are first drawn.
    .catch(() => undefined)
    .then(() => {
      ready = !gone;
    });

  let ratio = 1;
  let width = 1;
  let height = 1;
  let level = 0;
  const lamps: Lamp[] = Array.from({ length: LAMPS }, () => ({ at: new THREE.Vector3(), color: new THREE.Color(), power: 0 }));
  const pixels = new THREE.Vector2();
  const moonDirection = new THREE.Vector3();
  const lantern = new THREE.Vector3();
  const nightAir = new THREE.Color('#8fabdd');
  const dawnAir = new THREE.Color('#ffd2a8');
  const nightSun = new THREE.Color('#aec4ff');
  const dawnSun = new THREE.Color('#ffb066');
  const nightFog = new THREE.Color('#16263f');
  const dawnFog = new THREE.Color('#d08a6a');
  const stormFog = new THREE.Color('#0b1422');
  const lightning = new THREE.Color('#dce6ff');

  const light = (slot: number, x: number, y: number, z: number, color: THREE.Color, power: number) => {
    const lamp = lamps[slot]!;
    lamp.at.set(x, y, z);
    lamp.color.copy(color);
    lamp.power = power;
  };
  const starlight = new THREE.Color('#dfe8ff');
  const paperGlow = new THREE.Color('#ffab55');
  const peek = new THREE.PerspectiveCamera(FOV, 1, 0.5, 1200);
  const corner = new THREE.Vector2();
  const boltAt = new THREE.Vector3();

  const size = () => {
    ratio = Math.min(window.devicePixelRatio || 1, SHARPEST[Math.min(level, SHARPEST.length - 1)]!);
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    pixels.set(Math.floor(width * ratio), Math.floor(height * ratio));
    mirror.setSize(Math.max(2, Math.floor(pixels.x / 2)), Math.max(2, Math.floor(pixels.y / 2)));
    fx.resize(height * ratio);
  };

  // What the water shows of things that move in it: a wake, a fin, a star.
  const owed = { wake: 0, fins: [0, 0], star: 0, logs: 0 };
  let lastBoat = Number.NaN;
  let speed = 0;
  /** Where his hips are under the water, which the water keeps clear of and the torch leaves from. */
  const diver = (pose: Pose) => {
    const dad = pose.father;
    const hip = hipHeight('father');
    return { x: dad.x - Math.sin(dad.roll) * hip, y: dad.y + Math.cos(dad.roll) * hip };
  };
  const stir = (pose: Pose, seconds: number) => {
    speed = Number.isNaN(lastBoat) || seconds <= 0 ? speed : Math.abs(pose.boat.x - lastBoat) / seconds;
    lastBoat = pose.boat.x;
    owed.wake += seconds * Math.min(speed, 4);
    if (owed.wake > 0.8) {
      owed.wake = 0;
      water.ripple(pose.boat.x - Math.cos(pose.boat.yaw) * 2.3, 0.2, pose.time, 0.32);
    }
    pose.sharks.forEach((shark, index) => {
      owed.fins[index]! += seconds;
      if (shark.alpha < 0.4 || shark.y < -1 || owed.fins[index]! < 0.24) return;
      owed.fins[index] = 0;
      water.ripple(shark.x - Math.cos(shark.yaw), shark.z, pose.time, 0.28);
    });
    // A log adrift leaves white water behind it.
    owed.logs += seconds;
    if (owed.logs > 0.45) {
      owed.logs = 0;
      for (const log of pose.weather.logs) if (log.alpha > 0.5) water.ripple(log.x, 0.3, pose.time, 0.62);
    }
    owed.star += seconds;
    if (pose.star.glow > 0.5 && pose.star.y < 0.6 && owed.star > 0.7) {
      owed.star = 0;
      water.ripple(pose.star.x, 0.35, pose.time, 0.3);
    }
  };

  /** The boat, the family and the shores as the water mirrors them. */
  const reflect = (tide: number) => {
    const was = unmirrored.map((part) => part.visible);
    for (const part of unmirrored) part.visible = false;
    // Mirrored about the water, wherever the tide has put it.
    scene.scale.y = -1;
    scene.position.y = 2 * tide;
    surface.constant = tide + 0.02;
    const sinks = sunk.map((plane) => plane.constant);
    for (const plane of sunk) {
      plane.normal.y = -1;
      plane.constant += 2 * tide;
    }
    renderer.setRenderTarget(mirror);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.setClearColor(0x000000, 1);
    sunk.forEach((plane, index) => {
      plane.normal.y = 1;
      plane.constant = sinks[index]!;
    });
    surface.constant = 1000;
    scene.scale.y = 1;
    scene.position.y = 0;
    unmirrored.forEach((part, index) => (part.visible = was[index]!));
  };
  let bursting: SeaEvent[] = [];

  /** What the water shows, for a view standing at `cameraX`. */
  const seaValues = (pose: Pose, cameraX: number, reflection: THREE.Texture | null, moonDirection: THREE.Vector3, torch: boolean) => {
    const under = diver(pose);
    const { weather } = pose;
    return {
      time: pose.time,
      dawn: pose.dawn,
      cameraX,
      lamps,
      moonDirection,
      moonLit: pose.moon.lit,
      lantern,
      glow: pose.boat.glow,
      ratio,
      boat: { x: pose.boat.x, yaw: pose.boat.yaw, speed, air: pose.boat.y - waveHeight(pose.boat.x, 0, pose.time, pose.sea) },
      beam: { aim: pose.boat.aim, power: torch ? pose.gear.torch : pose.boat.beam },
      sweep: { x: pose.island.beam, power: pose.island.glow * pose.island.lit },
      star: { x: pose.boat.x, y: pose.boat.y + 1.5, power: pose.star.held },
      shores: { home: 1 - smooth(0.4, 3, -pose.home.z), island: 1 - smooth(0.4, 3, -pose.island.z) },
      reflection,
      viewport: pixels,
      sea: pose.sea,
      cracks: weather.cracks,
      shadow: { x: weather.orca.x, alpha: weather.orca.alpha * (weather.orca.y < -0.3 ? 1 : 0), lit: weather.orca.lit },
      spout: weather.spout,
      rain: weather.rain,
      diver: { x: under.x, y: under.y, power: pose.gear.tether },
    };
  };

  /** Her, far off, through the round window: drawn into its corner of the screen and copied before the night is drawn over. */
  const lookIn = (pose: Pose, view: View) => {
    const { shown, x, y } = pose.window;
    const radius = Math.max(64, Math.min(112, view.height * 0.115));
    const centre = { x: lerp(-radius - 14, radius + 22, shown), y: radius + 74 };
    porthole.lay(centre.x, centre.y, radius, view.width, view.height, shown);
    if (shown <= 0.01) return;
    const side = Math.round(2 * radius * ratio);
    const half = Math.tan((FOV * Math.PI) / 360);
    const distance = 2.15 / half;
    // As near as she is when they are home, not sunk into the distance.
    const [deep, visible] = [home.root.position.z, porthole.mesh.visible];
    const were = offshore.map((part) => part.visible);
    for (const part of offshore) part.visible = false;
    home.root.position.z = 0;
    sinkHome(0);
    porthole.mesh.visible = false;
    peek.position.set(x, y + 0.3, distance);
    peek.updateProjectionMatrix();
    const fog = scene.fog as THREE.Fog;
    fog.near = distance + 30;
    fog.far = distance + 340;
    const left = 0;
    sky.set({ time: pose.time, dawn: pose.dawn, moon: pose.moon, streak: { alpha: 0, along: 0 }, storm: pose.weather.rain, flash: pose.weather.flash, bolt: -999, horizon: side / 2, focal: side / 2 / half, width: side, height: side, ratio, pan: x * 40 });
    moonDirection.set(0.4, 0.3, -0.8).normalize();
    water.set({ ...seaValues(pose, x, null, moonDirection, false), viewport: corner.set(side, side) });
    renderer.setViewport(left, 0, side / ratio, side / ratio);
    renderer.setScissor(left, 0, side / ratio, side / ratio);
    renderer.setScissorTest(true);
    renderer.render(scene, peek);
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, width, height);
    porthole.keep(renderer, corner.set(0, 0), side);
    home.root.position.z = deep;
    porthole.mesh.visible = visible;
    offshore.forEach((part, index) => (part.visible = were[index]!));
  };

  return {
    resize(view) {
      width = view.width;
      height = view.height;
      size();
    },
    quality(next) {
      if (next === level) return;
      level = next;
      size();
    },
    burst(events) {
      fx.burst(events);
      bursting.push(...events);
    },
    draw(pose, view, seconds, marks) {
      if (!ready) return false;
      const frame = pose.camera;
      const distance = distanceOf(frame, view);
      const horizon = frame.line - frame.eye * frame.ppm;
      camera.aspect = width / height;
      camera.position.set(frame.x, frame.eye, distance);
      // Looking straight ahead, with the lens shifted to put the waterline where it belongs.
      camera.setViewOffset(width, height, 0, height / 2 - horizon, width, height);
      camera.far = distance + 900;

      const { rain, flash } = pose.weather;
      const fog = scene.fog as THREE.Fog;
      fog.near = distance + 30 - 20 * rain;
      fog.far = distance + 340 - 220 * rain;
      fog.color.copy(nightFog).lerp(dawnFog, pose.dawn).lerp(stormFog, rain);
      air.color.copy(nightAir).lerp(dawnAir, pose.dawn).lerp(lightning, flash);
      // Lightning lights everything for a moment, softly.
      air.intensity = lerp(0.95, 1.7, pose.dawn) * (1 - 0.3 * rain) + 2.1 * flash;
      moon.color.copy(nightSun).lerp(dawnSun, pose.dawn);
      // A night near the new moon is darker, and a storm hides the moon.
      moon.intensity = lerp(0.6 + 1.05 * pose.moon.lit, 2.2, pose.dawn) * (1 - 0.6 * rain);
      moon.position.set(frame.x + lerp(14, -16, pose.dawn), lerp(18, 7, pose.dawn), 9);
      moon.target.position.set(frame.x, 0, 0);
      rim.position.set(frame.x - 10, 8, -12);

      boat.set(pose);
      father.set(pose.father);
      twinA.set(pose.twinA);
      twinB.set(pose.twinB);
      if (father.wound) {
        (father.wound.stain.material as THREE.MeshStandardMaterial).opacity = pose.wound.shirt;
        father.wound.stain.visible = pose.wound.shirt > 0.01;
        father.wound.cloth.scale.setScalar(Math.max(0.001, pose.wound.cloth));
      }
      for (const cape of shawls) {
        cape.visible = pose.wrap > 0.02;
        cape.scale.setScalar(Math.max(0.001, pose.wrap * (cape.userData.size as number)));
      }
      pose.sharks.forEach((shark, index) => sharks[index]!.set(shark));
      home.set(pose);
      island.set(pose);
      seabed.set(pose);
      star.set(pose);
      mate.set(pose);
      lowTide.set(pose);
      drift.set(pose);
      orca.set(pose);
      spout.set(pose);
      squid.set(pose);
      fall.set(pose, frame.x, ratio);
      paper.set(pose);
      gear.set(pose);
      ice.set(pose);
      sinkHome(pose.home.z);
      sinkIsland(pose.island.z);
      fx.update(pose, seconds, home);
      for (const event of bursting) {
        if (event.type === 'leap') water.ripple(event.x, 0.2, pose.time, 0.6);
        if (event.type === 'splash' || event.type === 'bite' || event.type === 'blow' || event.type === 'miss' || event.type === 'struck' || event.type === 'flash' || event.type === 'breach' || event.type === 'dive' || event.type === 'surface') {
          water.ripple(event.x + 0.9, 0.4, pose.time, 1);
          water.ripple(event.x - 0.9, 0.4, pose.time, 0.8);
        }
      }
      bursting = [];
      stir(pose, seconds);

      // What the water reflects: the lantern, the lighthouse, the fire and the windows.
      lantern.copy(boat.beam.position);
      light(0, lantern.x, lantern.y, lantern.z, colors.warm, 1.15 * pose.boat.glow);
      if (pose.weather.paper.alpha > 0.01) light(3, pose.weather.paper.x, pose.weather.paper.y, 0.6, paperGlow, 1.4 * pose.weather.paper.alpha);
      else light(3, -7.9, 2.1, pose.home.z - 0.6, colors.warm, 1.2);
      light(1, PLACES.lighthouse, 8.9, pose.island.z, colors.lamp, 2.4 * pose.island.lit);
      light(2, home.fire.x, home.fire.y + 0.2, pose.home.z + 0.6, colors.warm, 1.1 * pose.home.fire);
      light(4, -5.5, 2.1, pose.home.z - 0.6, colors.warm, 1.2);
      light(5, pose.star.held > 0.01 ? pose.boat.x : pose.star.x, pose.star.held > 0.01 ? 2.4 : pose.star.y + 0.2, 0.4, starlight, Math.max(1.5 * pose.star.glow, 2.4 * pose.star.held));
      // Her window is drawn first, into its corner, and the night over it.
      lookIn(pose, view);

      boltAt.set(pose.weather.bolt, 0, -60).project(camera);
      const moonAt = sky.set({ time: pose.time, dawn: pose.dawn, moon: pose.moon, streak: { alpha: pose.star.sky, along: pose.star.streak }, storm: rain, flash, bolt: ((boltAt.x + 1) / 2) * width * ratio, horizon: (height - horizon) * ratio, focal: distance * frame.ppm * ratio, width: width * ratio, height: height * ratio, ratio, pan: frame.x * frame.ppm * ratio });
      moonDirection.set(moonAt.x / ratio - width / 2, moonAt.y / ratio - (height - horizon), -distance * frame.ppm).normalize();
      fog.near = distance + 30 - 20 * rain;
      fog.far = distance + 340 - 220 * rain;

      const reflecting = level < 2;
      if (reflecting) reflect(pose.sea.tide);
      water.set(seaValues(pose, frame.x, reflecting ? mirror.texture : null, moonDirection, pose.gear.torch > 0.01));

      // A ring of a steady size on the screen, whatever the zoom: the lantern's charge, or the air left in his tank.
      spot.set(pose.boat.x + Math.cos(pose.boat.yaw) * 0.46, pose.boat.y + 2.31, 0.5);
      const left = marks.air;
      if (left !== null) chargeRing.set(spot, 27 / frame.ppm, left, tint.copy(left < 0.25 ? warning : breath), true, seconds);
      else chargeRing.set(spot, 27 / frame.ppm, pose.boat.ring, tint.copy(warm).lerp(cold, pose.boat.cold), marks.charge, seconds);

      veil.visible = pose.veil > 0.001;
      veil.material.uniforms.uDark!.value = pose.veil;
      renderer.render(scene, camera);
      return true;
    },
    dispose() {
      gone = true;
      ready = false;
      scene.traverse((part) => {
        const drawn = part as THREE.Mesh;
        drawn.geometry?.dispose();
        for (const material of [drawn.material].flat()) {
          if (!material) continue;
          for (const value of Object.values(material)) if (value instanceof THREE.Texture) value.dispose();
          material.dispose();
        }
      });
      scene.environment?.dispose();
      mirror.dispose();
      porthole.dispose();
      halo.dispose();
      renderer.dispose();
    },
  };
}
