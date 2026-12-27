/**
 * The whole scene: renderer, camera, lights and models. It draws whatever picture it is handed and decides nothing.
 */
import * as THREE from 'three';
import { distanceOf, FOV, type View } from '../../../lib/sea/camera';
import { clamp, lerp, smooth } from '../../../lib/sea/math';
import type { Pose } from '../../../lib/sea/pose';
import { PANEL, panelY } from '../../../lib/sea/tower';
import { waveHeight } from '../../../lib/sea/water';
import { PLACES, type SeaEvent } from '../../../lib/sea/world';
import { makeBoat } from './models/boat';
import { makeCrab } from './models/crab';
import { makeCue } from './models/cue';
import { makeDance } from './models/dance';
import { makeFriends } from './models/friends';
import { makeGifts } from './models/gifts';
import { makeSights } from './models/sights';
import { makeDrift } from './models/drift';
import { makeFx } from './models/fx';
import { makeHome } from './models/home';
import { makeIce } from './models/ice';
import { makeIsland } from './models/island';
import { halo as haloTexture, palette as readPalette, solid } from './models/materials';
import { makeMate } from './models/mate';
import { makeOrca } from './models/orca';
import { makePaper } from './models/paper';
import { makePerson } from './models/person';
import { makeLowTide } from './models/reef';
import { makeRing } from './models/ring';
import { makeSeaBed } from './models/seabed';
import { SHARKS } from '../../../lib/sea/threats/shark';
import { makeShark } from './models/shark';
import { makeSpout } from './models/spout';
import { makeSquid } from './models/squid';
import { makeStar } from './models/star';
import { surfacesReady } from './models/surfaces';
import { makeFall } from './models/weather';
import { makeLens } from './lens';
import { makePorthole } from './porthole';
import { makeSky } from './sky';
import { LAMPS, makeWater, type Lamp } from './water';

/** Which of the game's marks to show: the lantern's charge. */
export interface Marks {
  charge: boolean;
}

export interface Stage {
  /** The canvas and the view in CSS pixels. */
  resize(view: View): void;
  /** False while the scene is still being built. */
  draw(pose: Pose, view: View, seconds: number, marks: Marks): boolean;
  burst(events: readonly SeaEvent[]): void;
  /** 0 draws everything; each step up gives up some sharpness, then the shadows and the lens, then the reflections. */
  quality(level: number): void;
  dispose(): void;
}

/** Never more than one and a half device pixels for a CSS pixel: past that the eye gains nothing and the frame rate drops. */
const SHARPEST = [1.5, 1.2, 1.2, 1] as const;
/** From this step of quality on, there are no shadows or lens; and from the next, no reflections. */
const PLAIN = 2;
const BARE = 3;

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
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // Drawn once a frame, for the screen alone: not again for the mirrored picture or her window.
  renderer.shadowMap.autoUpdate = false;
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
  const father = makePerson('father', colors, colors.tee);
  const twinA = makePerson('twin', colors, colors.green);
  const twinB = makePerson('twin', colors, colors.amber);
  const sharks = Array.from({ length: SHARKS }, () => makeShark(halo));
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
  const ice = makeIce(father, twinA, twinB, home.mother);
  const porthole = makePorthole();
  const friends = makeFriends(colors, halo);
  const sights = makeSights(halo);
  const crab = makeCrab();
  const cue = makeCue();
  const dancing = makeDance(home.mother);
  const gifts = makeGifts(colors, halo);
  // Before the shores are clipped, or what stands at home would show through the far sea.
  home.root.add(gifts.ashore);
  boat.root.add(gifts.aboard);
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

  moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048);
  Object.assign(moon.shadow.camera, { left: -16, right: 16, top: 12, bottom: -10, near: 2, far: 60 });
  Object.assign(moon.shadow, { bias: -0.0005, normalBias: 0.03, radius: 2.5 });
  /** A flame's shadows, only as far as they can be told from the dark. */
  const flame = (light: THREE.PointLight, far: number) => {
    light.castShadow = true;
    light.shadow.mapSize.set(512, 512);
    Object.assign(light.shadow.camera, { near: 0.14, far });
    Object.assign(light.shadow, { bias: -0.006, normalBias: 0.025, radius: 3, autoUpdate: false, needsUpdate: true });
  };
  flame(boat.lamp, 5);
  flame(home.blaze, 6);
  const shadowed = [moon, boat.lamp, home.blaze];
  for (const part of [boat.root, father.root, twinA.root, twinB.root, home.root, island.root, friends.root, drift.root, paper.root]) solid(part);
  const shade = (strength: number) => {
    for (const light of shadowed) light.shadow.intensity = strength;
  };
  let fresh = true;

  const lens = makeLens();

  const chargeRing = makeRing();
  const warm = new THREE.Color('#ffc374');
  const cold = new THREE.Color('#7f9cc4');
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

  scene.add(sky.mesh, water.root, seabed.root, boat.root, boat.beam, father.root, twinA.root, twinB.root, ...sharks.map((shark) => shark.root), home.root, island.root, star.root, mate.root, fx.root, air, moon, moon.target, rim);
  scene.add(lowTide.root, drift.root, orca.root, spout.root, squid.root, fall.root, paper.root, ice.root);
  /** Laid over the finished picture, so that the lens leaves them as they are. */
  const over = new THREE.Scene();
  over.add(chargeRing.mesh, porthole.mesh, veil);
  scene.add(friends.root, sights.root, crab.root, cue.root);
  /** Under the sea or far out on it: nothing her window on the shore can see. None holds a light, whose going would rebuild shaders. */
  const offshore = [seabed.root, lowTide.root, drift.root, orca.root, spout.root, squid.root, friends.root, sights.root, crab.root, cue.root];
  /** What the water does not mirror. */
  const unmirrored = [sky.mesh, water.root, seabed.root, fx.root, boat.beam, lowTide.root, drift.root, orca.root, fall.root, crab.root, cue.root, ...sharks.map((shark) => shark.root)];

  // Every shader is built now, for the screen and for the mirrored picture, without holding up the page: compiling one
  // the first time a shark appears would stall the night. Nothing is drawn until they are ready.
  let ready = false;
  let gone = false;
  renderer.setRenderTarget(mirror);
  const mirrorBuilt = renderer.compileAsync(scene, camera);
  renderer.setRenderTarget(null);
  void Promise.all([mirrorBuilt, renderer.compileAsync(scene, camera), renderer.compileAsync(over, camera), surfacesReady()])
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
    lens.resize(pixels.x, pixels.y);
    fx.resize(height * ratio);
  };

  // What the water shows of things that move in it: a wake, a fin, a star.
  const owed = { wake: 0, fins: [0, 0], star: 0 };
  let lastBoat = Number.NaN;
  let speed = 0;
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
  const seaValues = (pose: Pose, cameraX: number, reflection: THREE.Texture | null, moonDirection: THREE.Vector3) => {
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
      beam: { aim: pose.boat.aim, power: pose.boat.beam },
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
    const deep = home.root.position.z;
    const were = offshore.map((part) => part.visible);
    for (const part of offshore) part.visible = false;
    home.root.position.z = 0;
    sinkHome(0);
    peek.position.set(x, y + 0.3, distance);
    peek.updateProjectionMatrix();
    const fog = scene.fog as THREE.Fog;
    fog.near = distance + 30;
    fog.far = distance + 340;
    const left = 0;
    sky.set({ time: pose.time, dawn: pose.dawn, moon: pose.moon, streak: { alpha: 0, along: 0 }, storm: pose.weather.rain, flash: pose.weather.flash, bolt: -999, horizon: side / 2, focal: side / 2 / half, width: side, height: side, ratio, pan: x * 40 });
    moonDirection.set(0.4, 0.3, -0.8).normalize();
    water.set({ ...seaValues(pose, x, null, moonDirection), viewport: corner.set(side, side) });
    renderer.setViewport(left, 0, side / ratio, side / ratio);
    renderer.setScissor(left, 0, side / ratio, side / ratio);
    renderer.setScissorTest(true);
    renderer.render(scene, peek);
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, width, height);
    porthole.keep(renderer, corner.set(0, 0), side);
    home.root.position.z = deep;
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
      ice.set(pose);
      friends.set(pose);
      sights.set(pose);
      crab.set(pose);
      cue.set(pose);
      gifts.set(pose);
      dancing.set(pose);
      sinkHome(pose.home.z);
      sinkIsland(pose.island.z);
      fx.update(pose, seconds, home);
      for (const event of bursting) {
        if (event.type === 'leap') water.ripple(event.x, 0.2, pose.time, 0.6);
        if (event.type === 'splash' || event.type === 'bite' || event.type === 'blow' || event.type === 'miss' || event.type === 'struck' || event.type === 'flash' || event.type === 'breach') {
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
      // Her window is drawn first, into its corner, and the night over it. Neither it nor the mirrored picture has
      // shadows: both draw the scene where the maps were not made for.
      shade(0);
      lookIn(pose, view);

      boltAt.set(pose.weather.bolt, 0, -60).project(camera);
      const moonAt = sky.set({ time: pose.time, dawn: pose.dawn, moon: pose.moon, streak: { alpha: pose.star.sky, along: pose.star.streak }, storm: rain, flash, bolt: ((boltAt.x + 1) / 2) * width * ratio, horizon: (height - horizon) * ratio, focal: distance * frame.ppm * ratio, width: width * ratio, height: height * ratio, ratio, pan: frame.x * frame.ppm * ratio });
      moonDirection.set(moonAt.x / ratio - width / 2, moonAt.y / ratio - (height - horizon), -distance * frame.ppm).normalize();
      fog.near = distance + 30 - 20 * rain;
      fog.far = distance + 340 - 220 * rain;

      const reflecting = level < BARE;
      if (reflecting) reflect(pose.sea.tide);
      water.set(seaValues(pose, frame.x, reflecting ? mirror.texture : null, moonDirection));

      // A ring of a steady size on the screen, whatever the zoom: the lantern's charge.
      spot.set(pose.boat.x + Math.cos(pose.boat.yaw) * 0.46, pose.boat.y + 2.31, 0.5);
      chargeRing.set(spot, 27 / frame.ppm, pose.boat.ring, tint.copy(warm).lerp(cold, pose.boat.cold), marks.charge, seconds);

      veil.visible = pose.veil > 0.001;
      veil.material.uniforms.uDark!.value = pose.veil;

      const full = level < PLAIN;
      shade(full ? 1 : 0);
      renderer.shadowMap.needsUpdate = full || fresh;
      // A flame's six faces are drawn only while it burns where it can be seen.
      boat.lamp.shadow.needsUpdate = fresh || (full && pose.boat.glow > 0.05);
      home.blaze.shadow.needsUpdate = fresh || (full && pose.home.fire > 0.05 && pose.home.z > -3);
      fresh = false;
      if (full) {
        renderer.setRenderTarget(lens.target);
        renderer.render(scene, camera);
        renderer.setRenderTarget(null);
        const { kind, floor, shown } = pose.tower;
        // All but what is to be solved, and him beside it, goes soft: the panel of a lock, or, with the day's word
        // written over the page, only him.
        const lock = kind !== 0 && shown > 0.001;
        if (lock) spot.set(PLACES.lighthouse, panelY(floor), PANEL.z + pose.island.z);
        else spot.set(pose.father.x, pose.father.y + 1.05, pose.father.z);
        const depth = spot.z;
        spot.project(camera);
        const focus = {
          x: ((spot.x + 1) / 2) * pixels.x,
          y: ((spot.y + 1) / 2) * pixels.y,
          radius: (lock ? PANEL.size * 1.3 : 1.15) * frame.ppm * ratio * clamp(distance / (distance - depth), 0.2, 2),
        };
        lens.show(renderer, { near: camera.near, far: camera.far, from: distance + 14, to: distance + 70, soft: pose.soft, focus });
      } else renderer.render(scene, camera);
      renderer.autoClear = false;
      renderer.render(over, camera);
      renderer.autoClear = true;
      return true;
    },
    dispose() {
      gone = true;
      ready = false;
      for (const root of [scene, over]) {
        root.traverse((part) => {
          const drawn = part as THREE.Mesh;
          drawn.geometry?.dispose();
          for (const material of [drawn.material].flat()) {
            if (!material) continue;
            for (const value of Object.values(material)) if (value instanceof THREE.Texture) value.dispose();
            material.dispose();
          }
        });
      }
      for (const light of shadowed) light.shadow.dispose();
      lens.dispose();
      scene.environment?.dispose();
      mirror.dispose();
      porthole.dispose();
      halo.dispose();
      renderer.dispose();
    },
  };
}
