/**
 * One step of the night's rules: the boat, the weather, the light, what hunts them, and how the night goes on. Out to
 * the island, light the lighthouse, sail home to the dawn. Each hit, a bite or a blow from the sea, takes one of the
 * father's lives and puts the lantern out for a while; the third ends the trip, and the sea carries them safely home.
 */
import { hopLeft, OPEN_WATER, stepBoat, type Helm } from './boat';
import { haul, snagAt, startDive, stepDive, type Swim } from './diver';
import { inBeam, LIGHT, putOut, stepLantern, swing, type Point } from './light';
import { isOpen, newLock, nextTurn, piecesOf, scoreOf, turnPiece } from './locks/lock';
import { bleed, NIGHTS_BUILT, paceOf, stepBlood, stepDirector } from './nights';
import { stepPaper } from './paper';
import { newStar, STAR, stepStar } from './star';
import { passed, type Passing } from './threats/passing';
import { driveBack, flee, hunt as huntBelow, hunting, prowl, SHARK, stepShark, type Hunt } from './threats/shark';
import { FLOORS } from './tower';
import { clamp, smooth, towards } from './math';
import { dangers, iceOf, leadOf, pushOf, stepWeather, stirring, swellOf, tideOf } from './weather';
import { atSea, goTo, lanternAt, LIVES, newWorld, PLACES, playable, STEP, type Input, type SeaEvent, type SeaEventType, type World } from './world';

/** Seconds of the family getting ashore. */
export const DISEMBARK_SECONDS = 1.6;
/**
 * The climb: seconds in at the door and up one floor. At the top he looks out for a moment, the tower closes round him,
 * and he is down again, a floor in `down` seconds, where nobody sees. Today's word is waited for at the door this long,
 * and a lock that has come no nearer to opening in `glimmer` seconds shows which piece to turn.
 */
export const CLIMB = { door: 1.2, floor: 3.6, look: 0.9, close: 1.6, down: 0.25, word: 8, glimmer: 20 } as const;
/** He comes out of the door, then all three walk to the boat and climb in. */
export const BOARD_SECONDS = 5.4;
const DAWN_SECONDS = 9;
/** The sweep: how long it takes, how fast it crosses the water and how wide it falls; and the fewest and most seconds between two. */
export const BEAM = { seconds: 2.3, speed: 45, width: 2.2, often: 5, seldom: 9 } as const;
const BORE = { height: 1.5, speed: 12 } as const;
const VEIL_SECONDS = 0.6;
/** Seconds after a hit in which the sea's blows pass them by. */
export const GRACE = 2;
/** How far out from a harbour the weather comes to its full strength, in metres. */
const SHELTER = 7;
/** How many times longer the torch burns under the water than the lantern above it. */
export const TORCH_LASTS = 3;
/** How much later than planned a bite can come, slowed by the light on it, and the moment it takes to hop again. */
const LATE = 0.5;
const READY = 0.3;

type Tell = (type: SeaEventType, x: number, y: number) => void;

/** How dark the fade between two nights is, from 0 to 1. */
export const veilOf = ({ veil }: World): number => (veil === null ? 0 : veil < VEIL_SECONDS ? veil / VEIL_SECONDS : Math.max(0, 2 - veil / VEIL_SECONDS));

/** A click or a game key: the family sets out. Returns false while a night is under way. */
export function startNight(world: World): boolean {
  if (world.phase === 'moored') {
    goTo(world, 'out');
    world.star = newStar();
    return true;
  }
  if ((world.phase === 'morning' || world.phase === 'ashore') && world.veil === null) {
    world.veil = 0;
    return true;
  }
  return false;
}

function stepVeil(world: World, seconds: number): void {
  if (world.veil === null) return;
  const before = world.veil;
  world.veil += seconds;
  if (before < VEIL_SECONDS && world.veil >= VEIL_SECONDS) Object.assign(world, newWorld(world.night, world.weather.bag, world.weather.last), { time: world.time, veil: world.veil, phase: 'out' });
  if (world.veil !== null && world.veil >= 2 * VEIL_SECONDS) world.veil = null;
}

/** With no mouse to aim it, the beam finds the nearest danger: what is about to strike first, then what can be shown. */
function autoAim(world: World): number {
  const lamp = lanternAt(world);
  const { boat, weather, sea } = world;
  let best: Point | null = null;
  let score = Number.POSITIVE_INFINITY;
  const weigh = (x: number, y: number, urgent: number) => {
    if (urgent >= score) return;
    score = urgent;
    best = { x, y: y + sea.tide };
  };
  const far = (x: number, y: number) => Math.hypot(x - lamp.x, y + sea.tide - lamp.y);
  for (const shark of world.sharks) {
    if (shark.prey === 'boat' && hunting(shark.mode)) weigh(shark.x, shark.y, shark.mode === 'lunge' ? shark.lunge - shark.time : 10 + far(shark.x, shark.y));
  }
  for (const danger of dangers(weather, boat, boat.vx + pushOf(weather, boat.lowered))) {
    const soon = danger.eta < 4 ? (danger.light ? danger.eta : 3 + danger.eta) : 10 + far(danger.x, danger.y);
    weigh(danger.x, danger.y, soon);
  }
  if (best) return Math.atan2((best as Point).y - lamp.y, (best as Point).x - lamp.x);
  return boat.facing === 1 ? -0.5 : Math.PI + 0.5;
}

/** Under the water the torch finds the shark; else it follows the pointer, or points to the chain. */
function torchAim(world: World, input: Input): number {
  const { dive, weather } = world;
  const shark = world.sharks.find((each) => each.prey === 'diver' && hunting(each.mode));
  const at = shark ?? input.aim ?? snagAt(weather.wreck, dive.way);
  return Math.atan2(at.y - dive.y, at.x - dive.x);
}

/** How the keys or the pointer swim him. */
function swimOf(input: Input): Swim {
  const rise = ((input.rise ? 1 : 0) - (input.lower ? 1 : 0)) as -1 | 0 | 1;
  const keys = input.drive !== 0 || rise !== 0;
  return { drive: input.drive, rise, to: keys || input.target === null || !input.aim ? null : { x: input.target, y: input.aim.y }, kick: input.hop };
}

/** Where the tiller is put when nobody has it. */
function scripted(world: World): Helm {
  const { phase } = world;
  const target = phase === 'lamp' || phase === 'boarding' ? PLACES.dock : phase === 'moored' || phase === 'dawn' || phase === 'morning' ? PLACES.mooring : null;
  return { drive: 0, target, hop: false, lower: phase !== 'moored' };
}

/** Turns a piece of the lock before him, and glimmers for him if it has come no nearer for too long. */
function stepLock(world: World, input: Input, random: () => number, seconds: number, tell: Tell): void {
  const { tower } = world;
  if (tower.lock === null) {
    tower.lock = newLock(tower.open, random);
    Object.assign(tower, { chosen: 0, stuck: 0, best: scoreOf(tower.lock), glimmer: null });
  }
  const { lock } = tower;
  const count = piecesOf(lock.kind);
  if (input.choose !== 0) tower.chosen = (tower.chosen + input.choose + count) % count;
  const turn = input.pick ?? (input.twist === 0 ? null : { piece: tower.chosen, way: input.twist });
  if (turn && turn.piece >= 0 && turn.piece < count) {
    tower.chosen = turn.piece;
    turnPiece(lock, turn);
    tell('turn', PLACES.lighthouse, 3);
    const score = scoreOf(lock);
    if (score > tower.best || tower.glimmer === turn.piece) Object.assign(tower, { stuck: 0, glimmer: null });
    tower.best = Math.max(tower.best, score);
    if (isOpen(lock)) {
      Object.assign(tower, { open: tower.open + 1, lock: null, glimmer: null });
      tell('open', PLACES.lighthouse, 3);
      return;
    }
    // Still glimmering, it shows what is right to turn now.
    if (tower.glimmer !== null) tower.glimmer = nextTurn(lock)?.piece ?? null;
  }
  tower.stuck += seconds;
  if (tower.glimmer === null && tower.stuck >= CLIMB.glimmer) {
    tower.glimmer = nextTurn(lock)?.piece ?? null;
    tower.helps += 1;
  }
}

/**
 * Up the lighthouse: in at the door, then floor by floor as each way opens, through three locks or with the day's word.
 * At the top the lamp is lit.
 */
function stepTower(world: World, input: Input, random: () => number, seconds: number, tell: Tell): void {
  const { tower, lighthouse } = world;
  if (world.since < DISEMBARK_SECONDS) return;
  if (tower.bar === null) {
    // Today's word may still be on its way: they wait a little for it.
    if (input.word === 'coming' && world.since < DISEMBARK_SECONDS + CLIMB.word) return;
    tower.bar = input.word === 'ready' ? 'word' : 'locks';
  }
  tower.climb = towards(tower.climb, tower.open, seconds / (tower.climb < 0 ? CLIMB.door : CLIMB.floor));
  if (tower.climb < tower.open) return;
  if (tower.open >= FLOORS) {
    lighthouse.lit = true;
    lighthouse.period = clamp(BEAM.often + tower.helps, BEAM.often, BEAM.seldom);
    // The first sweep comes as they push off.
    lighthouse.clock = 0;
    tell('lamp', PLACES.lighthouse, 10);
    goTo(world, 'boarding');
  } else if (tower.bar === 'locks') {
    stepLock(world, input, random, seconds, tell);
  } else if (input.solved) {
    Object.assign(tower, { open: FLOORS, helps: input.solved.helps });
    tell('open', PLACES.lighthouse, 3);
  }
}

export function stepWorld(world: World, input: Input, random: () => number, seconds: number = STEP): SeaEvent[] {
  const events: SeaEvent[] = [];
  const tell: Tell = (type, x, y) => events.push({ type, x, y });
  stepVeil(world, seconds);
  world.time += seconds;
  world.since += seconds;
  const { boat, lantern, lighthouse, sea, weather, dive } = world;
  const control = playable(world.phase);
  const { bore } = sea;

  /** A bite, or a blow from the sea: a life, the lantern out, and at the third the sea carries them home. */
  const hurt = (kind: 'bite' | 'blow', x: number, y: number) => {
    // Only one can end the night, and a blow just after another finds them already down.
    if (!playable(world.phase) || (kind === 'blow' && world.time - world.wound.since < GRACE)) return;
    tell(kind, x, y);
    world.wound.hits += 1;
    world.wound.since = world.time;
    if (kind === 'bite') {
      world.wound.bled = true;
      bleed(world, x, y);
    }
    if (world.wound.hits >= LIVES) {
      Object.assign(bore, { x: boat.x + 8, height: 0 });
      haul(dive);
      goTo(world, 'washing');
      tell('lost', boat.x, 0);
    } else {
      putOut(lantern);
      tell('dark', boat.x, 2);
    }
  };

  // The boat. A lost trip rides the wave home; beached, it stays where it lies. Caught on the chain, or with him still in
  // the water, it is held.
  const was = boat.x;
  const caught = weather.wreck.caught || dive.stage !== 'none';
  let splashed = false;
  if (world.phase === 'washing') {
    bore.height = Math.min(BORE.height, bore.height + (BORE.height / 0.7) * seconds);
    bore.x -= BORE.speed * seconds;
    if (bore.x <= boat.x + 0.6) {
      boat.vx = -BORE.speed;
      boat.x = Math.max(PLACES.aground, bore.x - 0.6);
      if (boat.x <= PLACES.aground) {
        boat.vx = 0;
        boat.facing = -1;
        goTo(world, 'ashore');
      }
    } else {
      stepBoat(boat, scripted(world), seconds, PLACES.aground, PLACES.dock);
    }
  } else {
    bore.height = Math.max(0, bore.height - BORE.height * seconds);
    if (bore.height > 0) bore.x -= BORE.speed * 0.4 * seconds;
    if (world.phase !== 'ashore') {
      const helm: Helm = caught ? { drive: 0, target: null, hop: false, lower: true } : control ? input : scripted(world);
      const going = control && !caught ? { push: pushOf(weather, input.lower), ice: iceOf(weather) } : OPEN_WATER;
      const news = stepBoat(boat, helm, seconds, PLACES.mooring, PLACES.dock, going);
      if (caught) Object.assign(boat, { x: was, vx: 0 });
      splashed = news.splashed;
      if (news.leapt) tell('leap', boat.x, 0);
      if (news.splashed) tell('splash', boat.x, 0);
    }
  }

  // A star fallen into the sea: its light is theirs for a while.
  if (control) {
    const sky = { boatX: boat.x, facing: boat.facing, atSea: atSea(boat.x), homeward: world.phase === 'back', from: PLACES.homeHarbour + 2, to: PLACES.islandHarbour - 2 };
    const news = stepStar(world.star, sky, seconds, random);
    if (news === 'star') tell('star', boat.x, 8);
    if (news === 'caught') {
      tell('caught', boat.x, 1);
      if (lantern.dark > 0) tell('relit', boat.x, 2);
      Object.assign(lantern, { dark: 0, spent: false });
    }
  }
  const starlit = control && world.star.state === 'held';
  if (starlit) lantern.charge = LIGHT.full;

  // The light, on the mast or in his hand under the water. It costs nothing in harbour, nor by starlight.
  const swimming = dive.stage === 'swim';
  const busy = dive.stage !== 'none' && !swimming;
  const held = (control || world.phase === 'lamp') && input.light && !busy;
  if (stepLantern(lantern, held, control && input.press && !busy, !control || starlit || !atSea(boat.x), seconds)) tell('relit', boat.x, 2);
  // His torch lasts three times as long as the lantern: the ring shows his air, not its charge.
  if (swimming && lantern.shining && !starlit) lantern.charge = Math.min(LIGHT.full, lantern.charge + seconds * (1 - 1 / TORCH_LASTS));
  const lamp = lanternAt(world);
  const goal = swimming ? torchAim(world, input) : input.aim && (control || world.phase === 'lamp') ? Math.atan2(input.aim.y - lamp.y, input.aim.x - lamp.x) : autoAim(world);
  lantern.aim = swing(lantern.aim, goal, seconds);

  // The weather, and what it brings.
  const source: Point = swimming ? { x: dive.x, y: dive.y } : lamp;
  const litAt = (x: number, y: number, radius: number) =>
    (starlit && Math.abs(x - boat.x) < STAR.light) || (lighthouse.beam !== null && Math.abs(x - lighthouse.beam) < BEAM.width) || (lantern.shining && inBeam(source, lantern.aim, { x, y: y + sea.tide }, radius));
  const leg = world.phase === 'out' ? 1 : world.phase === 'back' ? -1 : 0;
  const passing: Passing = { was, x: boat.x, vx: boat.vx, air: boat.air, lowered: boat.lowered, way: leg || weather.leg || 1, lead: leadOf(weather, boat), seconds, random, level: world.night, lit: litAt, hurt };
  const shelter = smooth(PLACES.homeHarbour, PLACES.homeHarbour + SHELTER, boat.x) * (1 - smooth(PLACES.islandHarbour - SHELTER, PLACES.islandHarbour, boat.x));
  const breaching = weather.orca.mode === 'breach';
  const change = stepWeather(weather, leg, passing, { atSea: control && atSea(boat.x), time: world.time, from: PLACES.homeHarbour, to: PLACES.islandHarbour, shelter });
  if (change === 'sign') tell('sign', boat.x, 0);
  if (change === 'thunder') tell('thunder', weather.bolt, 0);
  if (!breaching && weather.orca.mode === 'breach') tell('breach', weather.orca.x, 0);
  sea.tide = tideOf(weather);
  sea.swell = swellOf(weather);

  // The wreck's chain catches the boat, and he goes down to free it.
  const { wreck } = weather;
  if (control && leg !== 0 && wreck.on && !wreck.caught && !wreck.freed && passed(wreck.x, wreck.x, was, boat.x)) {
    Object.assign(boat, { x: wreck.x, vx: 0 });
    wreck.caught = true;
    startDive(dive, { boatX: boat.x, way: leg, tide: sea.tide });
    world.sharks.forEach((shark) => flee(shark, boat.x));
    tell('chain', boat.x, 0);
  }
  if (dive.stage !== 'none') {
    const swim = control ? swimOf(input) : { drive: 0 as const, rise: 0 as const, to: null, kick: false };
    const news = stepDive(dive, wreck, swim, { boatX: boat.x, way: dive.way, tide: sea.tide }, seconds);
    if (news === 'splash') tell('dive', dive.x, sea.tide);
    if (news === 'freed' || news === 'gasp') Object.assign(wreck, { caught: false, freed: true });
    if (news === 'freed') tell('freed', dive.x, dive.y);
    if (news === 'gasp') hurt('blow', dive.x, dive.y);
    if (news === 'surface') tell('surface', boat.x, sea.tide);
  }

  // What hunts.
  if (dive.stage === 'none') stepDirector(world, seconds, random);
  else if (dive.stage === 'swim') {
    dive.prowl -= seconds;
    const free = world.sharks.find((shark) => shark.mode === 'gone');
    if (dive.prowl <= 0 && free && !world.sharks.some((shark) => shark.prey === 'diver' && shark.mode !== 'gone')) huntBelow(free, dive, random() < 0.5 ? -1 : 1);
  }
  // Bites on their way, and the one just made: no two may come closer than can be answered. Nor may one come while
  // something of the sea has to be hopped, or a spout let by: a bite in the light comes late, so before it too.
  const coming = world.sharks.flatMap((shark) => (shark.mode === 'lunge' ? [shark.lunge - shark.time] : []));
  if (world.time - world.director.struck < SHARK.apart) coming.push(world.director.struck - world.time);
  for (const danger of dangers(weather, boat, boat.vx + pushOf(weather, boat.lowered))) {
    if ((danger.hop || danger.wait) && danger.eta < 3.5) coming.push(danger.eta, danger.eta - LATE);
  }
  // Nor before the boat is down from a hop, with a moment to make another.
  const busyFor = hopLeft(boat);
  if (busyFor > 0) coming.push(busyFor + READY - SHARK.apart);
  const pace = paceOf(world.night, stirring(weather) ? 'storm' : lantern.dark > 0 ? 'frenzy' : world.phase === 'back' ? 'back' : 'out');
  // White and all round, starlight drives off whatever comes near.
  if (starlit) {
    for (const shark of world.sharks) {
      if (!hunting(shark.mode) || Math.abs(shark.x - boat.x) > STAR.light) continue;
      tell('repel', shark.x, shark.y);
      driveBack(shark, boat.x, pace.away);
    }
  }
  const hunt: Hunt = {
    boat,
    lantern,
    lamp,
    atSea: control && atSea(boat.x) && dive.stage === 'none',
    pace,
    coming,
    splashed,
    tide: sea.tide,
    random,
  };
  for (const shark of world.sharks) {
    if (shark.prey === 'diver') {
      if (dive.stage !== 'swim') flee(shark, boat.x);
      const news = prowl(shark, { x: dive.x, y: dive.y, torch: { on: lantern.shining, aim: lantern.aim }, random }, seconds);
      if (news === 'bite') hurt('bite', dive.x, dive.y);
      else if (news) tell(news, shark.x, shark.y);
      continue;
    }
    const news = stepShark(shark, hunt, seconds);
    if (news === null) continue;
    if (news === 'bite' || news === 'miss' || news === 'flash') {
      world.director.struck = world.time;
      coming.push(0);
    }
    if (news === 'bite') hurt('bite', boat.x, -0.35);
    else {
      if (news === 'struck') bleed(world, shark.x, -0.35);
      tell(news, shark.x, shark.y);
    }
  }
  stepBlood(world, seconds);

  // The paper lantern she sends when theirs goes out.
  if (control) {
    const news = stepPaper(world.paper, { boatX: boat.x, dark: lantern.dark > 0, atSea: atSea(boat.x) && dive.stage === 'none' }, seconds);
    if (news === 'sent') tell('sent', world.paper.x, world.paper.y);
    if (news === 'caught') {
      if (lantern.dark > 0) tell('relit', boat.x, 2);
      Object.assign(lantern, { dark: 0, spent: false, charge: LIGHT.full });
    }
  }

  // The lighthouse, once lit, sweeps the sea on the way home.
  lighthouse.beam = null;
  if (lighthouse.lit) {
    lighthouse.clock += seconds;
    const into = lighthouse.clock % lighthouse.period;
    if (into < BEAM.seconds) lighthouse.beam = PLACES.lighthouse - into * BEAM.speed;
  }
  if (lighthouse.beam !== null && world.phase === 'back') {
    for (const shark of world.sharks) {
      if (!(hunting(shark.mode) || shark.mode === 'circle') || Math.abs(shark.x - lighthouse.beam) > BEAM.width) continue;
      tell('repel', shark.x, shark.y);
      flee(shark, boat.x);
    }
  }

  // How the night goes on.
  switch (world.phase) {
    case 'out':
      if (boat.x >= PLACES.dock - 0.6) goTo(world, 'lamp');
      break;
    case 'lamp':
      stepTower(world, input, random, seconds, tell);
      break;
    case 'boarding':
      if (world.since >= CLIMB.look + CLIMB.close) world.tower.climb = towards(world.tower.climb, -1, seconds / CLIMB.down);
      if (world.since >= BOARD_SECONDS) {
        goTo(world, 'back');
        world.star = newStar(world.star.fallen);
      }
      break;
    case 'back':
      if (boat.x <= PLACES.mooring + 1.4) {
        tell('won', boat.x, 0);
        goTo(world, 'dawn');
        // The next trip will be harder.
        world.night = Math.min(NIGHTS_BUILT, world.night + 1);
      }
      break;
    case 'dawn':
      if (world.since >= DAWN_SECONDS) goTo(world, 'morning');
      break;
  }
  return events;
}
