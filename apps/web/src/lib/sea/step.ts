/**
 * One step of the night's rules: the boat, the weather, the light, what hunts them, and how the night goes on. Out to
 * the island, light the lighthouse, sail home to the dawn. Each hit, a bite or a blow from the sea, takes one of the
 * father's lives and puts the lantern out for a while; the third ends the trip, and the sea carries them safely home.
 */
import { BOAT, hopLeft, OPEN_WATER, stepBoat, type Helm } from './boat';
import { stepCourse } from './course';
import { CRAB, stepCrab } from './crab';
import { stepCue } from './cues';
import { held, stepGlimpse } from './glimpse';
import { bedHeight } from './ground';
import { inBeam, LIGHT, putOut, stepLantern, swing, type Point } from './light';
import { drag, isOpen, newLock, nextTurn, piecesOf, press, scoreOf, turnPiece } from './locks/lock';
import { bleed, NIGHTS_BUILT, paceOf, stepBlood, stepDirector } from './nights';
import { stepPaper } from './paper';
import { friendFor, RESCUE, stepRescue } from './rescue';
import { carried, stepSight } from './sight';
import { newStar, STAR, stepStar } from './star';
import type { Passing } from './threats/passing';
import { driveBack, flee, hunting, SHARK, stepShark, type Hunt } from './threats/shark';
import { FLOORS } from './tower';
import { clamp, smooth, towards } from './math';
import { dangers, iceOf, leadOf, pushOf, raging, stepWeather, swellOf, tideOf } from './weather';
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
export const DAWN_SECONDS = 9;
/** The sweep: how long it takes, how fast it crosses the water and how wide it falls; and the fewest and most seconds between two. */
export const BEAM = { seconds: 2.3, speed: 45, width: 2.2, often: 5, seldom: 9 } as const;
const BORE = { height: 1.5, speed: 12 } as const;
const VEIL_SECONDS = 0.6;
/** Seconds after a hit in which the sea's blows pass them by. */
export const GRACE = 2;
/** How far out from a harbour the weather comes to its full strength, in metres. */
const SHELTER = 7;
/** The moment it takes to hop again. */
const READY = 0.3;
/** A hop this near before a bite or a blow (seconds) is at the last instant; any sooner and it is only early. */
const LAST = { shark: [0.24, 0.45], sea: [0.18, 0.4] } as const;
/** How long after a last-instant hop, unhurt, it pays off. */
const DARE_SECONDS = 0.85;
/** How long before a danger the dog barks at it, and the least between two barks. */
const BARK = { ahead: 1.1, rest: 2.5 } as const;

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
  if (before < VEIL_SECONDS && world.veil >= VEIL_SECONDS) Object.assign(world, newWorld(world.night, world.weather.bag, world.weather.last, world.memory), { time: world.time, veil: world.veil, phase: 'out' });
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
    if (hunting(shark.mode)) weigh(shark.x, shark.y, shark.mode === 'lunge' ? shark.lunge - shark.time : 10 + far(shark.x, shark.y));
  }
  for (const danger of dangers(weather, boat, boat.vx + pushOf(weather, boat.lowered))) {
    const soon = danger.eta < 4 ? (danger.light ? danger.eta : 3 + danger.eta) : 10 + far(danger.x, danger.y);
    weigh(danger.x, danger.y, soon);
  }
  // A friend whose help takes the light, a ghost ship to answer, and with nothing else about, the crab below.
  const { rescue, sight, crab } = world;
  if (rescue.state === 'adrift' && rescue.who !== 'dog' && Math.abs(rescue.x - boat.x) < RESCUE.seen) weigh(rescue.x, RESCUE.height[rescue.who!], 8);
  if (sight.kind === 'ghost' && sight.state === 'on') weigh(sight.x, 1.8, 9);
  if (!best && atSea(boat.x)) weigh(crab.x, bedHeight(crab.x, CRAB.z) - sea.tide, 100);
  if (best) return Math.atan2((best as Point).y - lamp.y, (best as Point).x - lamp.x);
  return boat.facing === 1 ? -0.5 : Math.PI + 0.5;
}

/** Whether something is so near that only a hop made now would still clear it, and none sooner was needed. */
function lastInstant(world: World): boolean {
  const { boat, weather, sharks } = world;
  const within = (value: number, [low, high]: readonly [number, number]) => value >= low && value <= high;
  if (sharks.some((shark) => shark.mode === 'lunge' && within((shark.lunge - shark.time) / (shark.inLight ? SHARK.slowed : 1), LAST.shark))) return true;
  return dangers(weather, boat, boat.vx + pushOf(weather, boat.lowered)).some((danger) => danger.hop && within(danger.eta, LAST.sea));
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
  const count = piecesOf(lock);
  /** The piece a click, the held pointer or the arrows turned on this step. */
  let turned: number | null = null;
  if (input.pick && input.pick.piece >= 0 && input.pick.piece < count) {
    tower.chosen = input.pick.piece;
    if (turnPiece(lock, input.pick)) turned = input.pick.piece;
  } else if (input.drag !== null && input.drag >= 0 && input.drag < count && drag(lock, input.drag)) {
    turned = tower.chosen = input.drag;
  } else if (input.choose !== 0 || input.twist !== 0) {
    const pressed = press(lock, tower.chosen, input.choose, input.twist);
    tower.chosen = pressed.chosen;
    if (pressed.turned) turned = pressed.chosen;
  }
  if (turned !== null) {
    tell('turn', PLACES.lighthouse, 3);
    const score = scoreOf(lock);
    const followed = tower.glimmer === turned;
    // Following the glimmer back out of a candles' dead end, it keeps showing the way until there is something gained.
    if (score > tower.best) Object.assign(tower, { stuck: 0, glimmer: null });
    else if (followed) Object.assign(tower, { stuck: 0, glimmer: lock.kind === 'candles' ? (nextTurn(lock)?.piece ?? null) : null });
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
  const { boat, lantern, lighthouse, sea, weather, course } = world;
  const control = playable(world.phase);
  const { bore } = sea;

  /** A bite, or a blow from the sea: a life, the lantern out, and at the third the sea carries them home. */
  const hurt = (kind: 'bite' | 'blow', x: number, y: number) => {
    // Only one can end the night, and a blow just after another finds them already down.
    if (!playable(world.phase) || (kind === 'blow' && world.time - world.wound.since < GRACE)) return;
    // The turtle they saved takes one on its shell, and swims away.
    if (world.aboard.turtle) {
      world.aboard.turtle = false;
      world.wound.since = world.time;
      tell('shield', x, y);
      return;
    }
    tell(kind, x, y);
    world.wound.hits += 1;
    world.wound.since = world.time;
    if (kind === 'bite') {
      world.wound.bled = true;
      bleed(world, x, y);
    }
    if (world.wound.hits >= LIVES) {
      Object.assign(bore, { x: boat.x + 8, height: 0 });
      goTo(world, 'washing');
      tell('lost', boat.x, 0);
    } else {
      putOut(lantern);
      tell('dark', boat.x, 2);
    }
  };

  // The boat. A lost trip rides the wave home; beached, it stays where it lies.
  const was = boat.x;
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
      const helm: Helm = control ? input : scripted(world);
      const going = control ? { push: pushOf(weather, input.lower) + carried(world.sight).push, ice: iceOf(weather) } : OPEN_WATER;
      // A hop at the very last instant, unhurt, pays off.
      if (control && input.hop && boat.hop === 'none' && lastInstant(world)) world.dare = { at: world.time, hits: world.wound.hits };
      const news = stepBoat(boat, helm, seconds, PLACES.mooring, PLACES.dock, going);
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

  // The light. It costs nothing in harbour, nor by starlight; with the fisherman beside them it fills twice as fast.
  const pressing = (control || world.phase === 'lamp') && input.light;
  if (stepLantern(lantern, pressing, control && input.press, !control || starlit || !atSea(boat.x), seconds, world.aboard.fisher ? 2 : 1)) tell('relit', boat.x, 2);
  const lamp = lanternAt(world);
  const goal = input.aim && (control || world.phase === 'lamp') ? Math.atan2(input.aim.y - lamp.y, input.aim.x - lamp.x) : autoAim(world);
  lantern.aim = swing(lantern.aim, goal, seconds);

  // Where the crossing has got to, then the weather and what it brings.
  const litAt = (x: number, y: number, radius: number) =>
    (starlit && Math.abs(x - boat.x) < STAR.light) || (lighthouse.beam !== null && Math.abs(x - lighthouse.beam) < BEAM.width) || (lantern.shining && inBeam(lamp, lantern.aim, { x, y: y + sea.tide }, radius));
  const leg = world.phase === 'out' ? 1 : world.phase === 'back' ? -1 : 0;
  stepCourse(course, leg, boat.x, weather.leg === leg && weather.stage === 'on', random);
  if (control) {
    const found = stepRescue(world.rescue, { course, boatX: boat.x, vx: boat.vx, lit: litAt, shining: lantern.shining, due: () => friendFor(world.memory.turn, world.memory.saved) }, seconds);
    if (found === 'found') world.memory.turn += 1;
    if (found === 'saved') {
      const who = world.rescue.who!;
      world.aboard[who] = true;
      if (!world.memory.saved.includes(who)) world.memory.saved.push(who);
      tell('rescued', world.rescue.x, 1);
    }
    const sighted = stepSight(world.sight, { course, boatX: boat.x, lit: litAt, random }, seconds);
    if (sighted) tell(sighted, world.sight.x, 2);
  }
  boat.lift = control ? carried(world.sight).lift : towards(boat.lift, 0, 2 * seconds);
  stepGlimpse(world, seconds);
  // The crab walks the bed after them, and lifts its claws when a light finds it.
  const bed = bedHeight(world.crab.x, CRAB.z);
  const spotted = control && ((starlit && Math.abs(world.crab.x - boat.x) < STAR.light) || (lantern.shining && inBeam(lamp, lantern.aim, { x: world.crab.x, y: bed }, CRAB.radius)));
  stepCrab(world.crab, atSea(boat.x) ? boat.x : world.crab.x + CRAB.lag, spotted, seconds);
  const passing: Passing = { was, x: boat.x, vx: boat.vx, air: boat.air, lowered: boat.lowered, way: leg || weather.leg || 1, lead: leadOf(weather, boat), tide: sea.tide, dark: lantern.dark > 0, seconds, random, level: world.night, lit: litAt, hurt };
  const shelter = smooth(PLACES.homeHarbour, PLACES.homeHarbour + SHELTER, boat.x) * (1 - smooth(PLACES.islandHarbour - SHELTER, PLACES.islandHarbour, boat.x));
  const breaching = weather.orca.mode === 'breach';
  const change = stepWeather(weather, leg, passing, { atSea: control && atSea(boat.x), signal: course.scene === 'sign', held: held(world.glimpse), time: world.time, from: PLACES.homeHarbour, to: PLACES.islandHarbour, shelter });
  if (change === 'sign') tell('sign', boat.x, 0);
  if (change === 'thunder') tell('thunder', weather.bolt, 0);
  if (!breaching && weather.orca.mode === 'breach') tell('breach', weather.orca.x, 0);
  sea.tide = tideOf(weather);
  sea.swell = swellOf(weather);

  // What hunts.
  stepDirector(world, seconds, random);
  // Bites on their way, and the one just made: no two may come closer than can be answered.
  const coming = world.sharks.flatMap((shark) => (shark.mode === 'lunge' ? [shark.lunge - shark.time] : []));
  if (world.time - world.director.struck < SHARK.apart) coming.push(world.director.struck - world.time);
  // Nor before the boat is down from a hop, with a moment to make another.
  const busyFor = hopLeft(boat);
  if (busyFor > 0) coming.push(busyFor + READY - SHARK.apart);
  const pace = paceOf(world.night, lantern.dark > 0 ? 'frenzy' : world.phase === 'back' ? 'back' : 'out');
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
    atSea: control && atSea(boat.x),
    pace,
    coming,
    splashed,
    tide: sea.tide,
    random,
  };
  for (const shark of world.sharks) {
    const news = stepShark(shark, hunt, seconds);
    if (news === null) continue;
    if (news === 'bite' || news === 'miss' || news === 'flash') {
      world.director.struck = world.time;
      coming.push(0);
    }
    if (news === 'bite') {
      // With the turtle beside them, the jaws meet its shell and not him, and the shark falls back.
      if (world.aboard.turtle) Object.assign(shark, { mode: 'fall', time: 0, vy: 1.4 });
      hurt('bite', boat.x, -0.35);
    } else {
      if (news === 'struck') bleed(world, shark.x, -0.35);
      tell(news, shark.x, shark.y);
      // A flash at the instant of the bite is a last instant too.
      if (news === 'flash') {
        boat.surge = BOAT.surge.seconds;
        tell('perfect', boat.x, 1);
      }
    }
  }
  stepBlood(world, seconds);
  // The perfect hop, once it has clearly got them through.
  if (world.dare && world.time - world.dare.at >= DARE_SECONDS) {
    if (control && world.wound.hits === world.dare.hits) {
      lantern.charge = Math.min(LIGHT.full, lantern.charge + LIGHT.reward);
      boat.surge = BOAT.surge.seconds;
      tell('perfect', boat.x, 1);
    }
    world.dare = null;
  }
  // The dog they saved barks towards the next danger before it shows.
  if (control && world.aboard.dog && world.time - world.barked > BARK.rest) {
    const soon = (course.scene === 'sharks' && !held(world.glimpse) && world.director.arrival > 0 && world.director.arrival < BARK.ahead) || (raging(weather) && weather.next > 0 && weather.next < BARK.ahead);
    if (soon) {
      world.barked = world.time;
      tell('bark', boat.x + (leg || 1) * 3, 1);
    }
  }

  // The paper lantern she sends when theirs goes out.
  if (control) {
    const news = stepPaper(world.paper, { boatX: boat.x, dark: lantern.dark > 0, atSea: atSea(boat.x) }, seconds);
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

  // The first time something shows, the key that answers it.
  if (control || world.phase === 'lamp') stepCue(world.cue, world, input, seconds);
  else world.cue.now = null;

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
        world.memory.trips += 1;
      }
      break;
    case 'dawn':
      if (world.since >= DAWN_SECONDS) goTo(world, 'morning');
      break;
  }
  return events;
}
