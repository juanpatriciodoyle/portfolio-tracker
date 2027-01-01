import { describe, expect, it } from 'vitest';
import { GLIMPSE, held, type Glimpsed } from '../glimpse';
import { newLook, settle, stepLook } from '../look';
import { SHIRTS, type Mother } from '../mother';
import { stirring, type WeatherKind } from '../weather';
import { STEP, type World } from '../world';
import { AVERAGE, ON_CI, PERFECT, playNight, RUSHER, seeded, type Skill } from './players';

/** Trips that between them bring the window on for each of its reasons. */
const TRIPS: readonly (readonly [Skill, (readonly WeatherKind[])?])[] = [[AVERAGE], [RUSHER], [AVERAGE, ['high', 'high']], [AVERAGE, ['waves', 'high']]];
const SEEDS = 8;

/** What has to be so as it opens for each. */
const CAUSE: Record<Glimpsed, (world: World) => boolean> = {
  send: ({ paper }) => paper.mode === 'waiting',
  flood: ({ weather }) => weather.kind === 'high' && stirring(weather),
  return: ({ phase, glimpse }) => phase === 'back' && glimpse.flooded,
  wood: ({ course }) => course.scene === 'wood',
};

/** What she is to be seen to have done before it shuts. */
const SHOWN: Record<Glimpsed, (mother: Mother) => boolean> = {
  send: ({ errand, walking, errandTime }) => errand === 'send' && !walking && errandTime > 1.1,
  flood: ({ asadoIn, shirts }) => asadoIn && shirts === 0,
  return: ({ asadoIn, shirts }) => !asadoIn && shirts === SHIRTS,
  wood: ({ chore, walking, time }) => chore === 'stoke' && !walking && time > 1.2,
};

/** Plays them all, with a fresh watcher for each. */
function play(watcher: () => (world: World) => void): void {
  for (const [skill, weathers] of TRIPS) {
    for (let seed = 1; seed <= SEEDS; seed += 1) playNight(skill, seed, watcher(), 1, weathers);
  }
}

describe('the round window on her', () => {
  it('opens for four things only, and for each once a trip', { timeout: 30_000 }, () => {
    const all = new Set<Glimpsed>();
    const wrong: string[] = [];
    play(() => {
      const shown: Glimpsed[] = [];
      let open: Glimpsed | null = null;
      return (world) => {
        const now = world.glimpse.left > 0 ? world.glimpse.about : null;
        if (now && now !== open) {
          // The wood can wait: it never cuts another short.
          if (shown.includes(now) || (now === 'wood' && open) || !CAUSE[now](world)) wrong.push(`${now} at ${world.time.toFixed(1)}`);
          shown.push(now);
          all.add(now);
        }
        open = now;
      };
    });
    expect(wrong).toEqual([]);
    expect([...all].sort()).toEqual(['flood', 'return', 'send', 'wood']);
  });

  it('lets nothing come for them from when it opens until it has shut', { timeout: 30_000 }, () => {
    const wrong: string[] = [];
    let steps = 0;
    play(() => {
      let was = false;
      let jellies = 0;
      let lurked = [false, false];
      return (world) => {
        const now = held(world.glimpse);
        const risen = world.weather.jellies.filter((jelly) => jelly.on).length;
        // One already at them finishes; nothing else is after them for more than the step that turns it away.
        const lurking = world.sharks.map(({ mode }) => now && !['gone', 'flee', 'bite', 'fall'].includes(mode));
        if (was && now) {
          steps += 1;
          world.sharks.forEach(({ mode }, i) => {
            if (lurking[i] && lurked[i]) wrong.push(`${mode} at ${world.time.toFixed(1)}`);
          });
          if (risen > jellies) wrong.push(`a jellyfish at ${world.time.toFixed(1)}`);
        }
        lurked = lurking;
        was = now;
        jellies = risen;
      };
    });
    expect(wrong).toEqual([]);
    expect(steps).toBeGreaterThan(1000);
  });

  it.skipIf(ON_CI)('shows her through whatever it opened on', { timeout: 60_000 }, () => {
    const missed: string[] = [];
    const through = new Set<Glimpsed>();
    const scene = { view: { width: 1440, height: 900, bottom: 650 }, playing: true, invited: false };
    for (const weathers of [['high', 'high'], ['waves', 'low']] as const) {
      for (let seed = 1; seed <= 12; seed += 1) {
        const look = newLook();
        const random = seeded(seed + 5);
        let settled = false;
        let open: { about: Glimpsed; at: number; done: boolean } | null = null;
        playNight(
          // Only one who is bitten has a lantern sent to them.
          seed % 2 ? PERFECT : AVERAGE,
          seed,
          (world) => {
            if (!settled) settle(look, world, scene, STEP, random);
            settled = true;
            stepLook(look, world, scene, STEP, random);
            const now = world.glimpse.left > 0 ? world.glimpse.about : null;
            if (open && open.about !== now) {
              // One cut short, by a flood or by home coming into sight, owes nothing.
              if (world.time - open.at > GLIMPSE[open.about] - 0.1) {
                through.add(open.about);
                if (!open.done) missed.push(`${open.about}, ${weathers.join(' and ')}, trip ${seed}`);
              }
              open = null;
            }
            if (now && !open) open = { about: now, at: world.time, done: false };
            if (open && SHOWN[open.about](look.mum)) open.done = true;
          },
          1,
          weathers,
        );
      }
    }
    expect(missed).toEqual([]);
    expect([...through].sort()).toEqual(['flood', 'return', 'send', 'wood']);
  });
});
