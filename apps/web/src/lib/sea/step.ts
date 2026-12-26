/**
 * One step of the night's rules: the boat, the light, what hunts it, and how the night goes on. Out to the island,
 * light the lighthouse, sail home to the dawn. Each bite takes one of the father's lives and puts the lantern out for a
 * while; the third ends the trip, and the sea carries them safely home.
 */
import { stepBoat, type Helm } from './boat';
import { LIGHT, putOut, stepLantern, swing } from './light';
import { isOpen, newLock, nextTurn, piecesOf, scoreOf, turnPiece } from './locks/lock';
import { bleed, NIGHTS_BUILT, paceOf, stepBlood, stepDirector } from './nights';
import { newStar, STAR, stepStar } from './star';
import { driveBack, flee, hunting, SHARK, stepShark, type Hunt, type Shark } from './threats/shark';
import { FLOORS } from './tower';
import { clamp, towards } from './math';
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
  if (before < VEIL_SECONDS && world.veil >= VEIL_SECONDS) Object.assign(world, newWorld(world.night), { time: world.time, veil: world.veil, phase: 'out' });
  if (world.veil !== null && world.veil >= 2 * VEIL_SECONDS) world.veil = null;
}

/** With no mouse to aim it, the beam finds the nearest danger. */
function autoAim(world: World): number {
  const lamp = lanternAt(world);
  let best: Shark | null = null;
  let score = Number.POSITIVE_INFINITY;
  for (const shark of world.sharks) {
    if (!hunting(shark.mode)) continue;
    const urgent = shark.mode === 'lunge' ? shark.lunge - shark.time : 10 + Math.hypot(shark.x - lamp.x, shark.y - lamp.y);
    if (urgent < score) {
      score = urgent;
      best = shark;
    }
  }
  if (best) return Math.atan2(best.y - lamp.y, best.x - lamp.x);
  return world.boat.facing === 1 ? -0.5 : Math.PI + 0.5;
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
  const { boat, lantern, lighthouse, bore } = world;
  const control = playable(world.phase);

  // The boat. A lost trip rides the wave home; beached, it stays where it lies.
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
      const news = stepBoat(boat, control ? input : scripted(world), seconds, PLACES.mooring, PLACES.dock);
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

  // The light costs nothing in harbour, nor by starlight.
  const held = (control || world.phase === 'lamp') && input.light;
  if (stepLantern(lantern, held, control && input.press, !control || starlit || !atSea(boat.x), seconds)) tell('relit', boat.x, 2);
  const lamp = lanternAt(world);
  const goal = input.aim && (control || world.phase === 'lamp') ? Math.atan2(input.aim.y - lamp.y, input.aim.x - lamp.x) : autoAim(world);
  lantern.aim = swing(lantern.aim, goal, seconds);

  // What hunts.
  stepDirector(world, seconds, random);
  // Bites on their way, and the one just made: no two may come closer than can be answered.
  const coming = world.sharks.flatMap((shark) => (shark.mode === 'lunge' ? [shark.lunge - shark.time] : []));
  if (world.time - world.director.struck < SHARK.apart) coming.push(world.director.struck - world.time);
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
      // Only one can end the night: whoever else was coming finds nobody to bite.
      if (!playable(world.phase)) continue;
      tell('bite', boat.x, 0);
      world.wound.bites += 1;
      world.wound.since = world.time;
      bleed(world, boat.x, -0.35);
      if (world.wound.bites >= LIVES) {
        Object.assign(bore, { x: boat.x + 8, height: 0 });
        goTo(world, 'washing');
        tell('lost', boat.x, 0);
      } else {
        putOut(lantern);
        tell('dark', boat.x, 2);
      }
    } else {
      if (news === 'struck') bleed(world, shark.x, -0.35);
      tell(news, shark.x, shark.y);
    }
  }
  stepBlood(world, seconds);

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
