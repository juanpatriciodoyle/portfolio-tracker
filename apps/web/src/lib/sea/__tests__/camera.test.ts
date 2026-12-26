import { describe, expect, it } from 'vitest';
import { cameraGoal, depthOf, distanceOf, project, restFrame, thingAt, unproject, type View } from '../camera';
import { groundAt, newWorld, PLACES } from '../world';

const VIEWS: View[] = [
  { width: 1920, height: 1080, bottom: 780 },
  { width: 1440, height: 900, bottom: 650 },
  { width: 1000, height: 800, bottom: 640 },
  { width: 1366, height: 700, bottom: 560 },
];

/** Where the things of the scene are while nothing has happened. */
const seen = (view: View) => {
  const camera = restFrame(view);
  return { camera, boat: { x: PLACES.mooring, y: 0 }, mother: { x: PLACES.line }, home: { z: depthOf('home', camera, view) }, island: { z: depthOf('island', camera, view) } };
};

/** The middle of something on the screen. */
function middle(view: View, x: number, y: number, z: number) {
  const at = project(seen(view).camera, view, x, y, z);
  return [at.sx, at.sy] as const;
}

describe.each(VIEWS)('at rest on $width × $height', (view) => {
  it('keeps the waterline under the words, and on the screen', () => {
    const { line } = restFrame(view);
    expect(line).toBeGreaterThan(view.bottom);
    expect(line).toBeLessThan(view.height);
  });

  it('shows home, the boat and the lighthouse, small and far', () => {
    const { island, camera } = seen(view);
    expect(island.z).toBeLessThan(-40);
    const tower = project(camera, view, PLACES.lighthouse, 5, island.z);
    expect(tower.sx).toBeGreaterThan(view.width / 2);
    expect(tower.sx).toBeLessThan(view.width);
    expect(tower.scale).toBeLessThan(0.45);
    for (const x of [PLACES.house, PLACES.mooring]) {
      const { sx } = project(camera, view, x, 1);
      expect(sx).toBeGreaterThan(0);
      expect(sx).toBeLessThan(view.width);
    }
  });

  it('finds the family, the house and the lighthouse under the pointer, and nothing in the sky', () => {
    const scene = seen(view);
    expect(thingAt(...middle(view, PLACES.mooring, 1.2, 0), scene, view)).toBe('family');
    expect(thingAt(...middle(view, PLACES.house, 2.5, scene.home.z), scene, view)).toBe('house');
    expect(thingAt(...middle(view, PLACES.lighthouse, 6, scene.island.z), scene, view)).toBe('lighthouse');
    expect(thingAt(view.width / 2, 40, scene, view)).toBeNull();
  });
});

describe('the camera', () => {
  const view = VIEWS[1]!;

  it('takes a point of the screen back to the place it shows', () => {
    const frame = restFrame(view);
    const at = project(frame, view, 12.5, -2);
    const back = unproject(frame, view, at.sx, at.sy);
    expect(back.x).toBeCloseTo(12.5);
    expect(back.y).toBeCloseTo(-2);
    expect(distanceOf(frame, view)).toBeGreaterThan(20);
  });

  it('goes to the boat while the game has the window, and back to home when it does not', () => {
    const world = newWorld(1);
    Object.assign(world, { phase: 'out' });
    world.boat.x = 50;
    expect(cameraGoal(world, view, true).x).toBeGreaterThan(45);
    expect(cameraGoal(world, view, false)).toEqual(restFrame(view));
  });

  it('brings the island to full size by the time they reach it', () => {
    const world = newWorld(1);
    Object.assign(world, { phase: 'lamp' });
    expect(depthOf('island', cameraGoal(world, view, true), view)).toBeCloseTo(0);
  });

  it('stands the lighthouse on rock and the house on the shore', () => {
    expect(groundAt(PLACES.lighthouse)).toBeGreaterThan(groundAt(PLACES.house));
    expect(groundAt(PLACES.house)).toBeGreaterThan(0);
  });
});
