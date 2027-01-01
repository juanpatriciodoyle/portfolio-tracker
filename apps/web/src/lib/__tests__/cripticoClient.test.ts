import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Criptico } from '../../contracts/criptico';
import { createMemoryStorage } from '../../test/memoryStorage';
import { cripticoSolved, dayCriptico } from '../cripticoClient';

const clue = (day: string): Criptico => ({
  id: `example.com:${day}`,
  day,
  parts: [{ text: 'Pista', role: '' }],
  answer: 'FARO',
  explanation: null,
  author: null,
  site: { name: 'Ejemplo', url: 'https://example.com' },
});
const NOON = new Date('2027-01-01T15:00:00Z');
const NEXT_DAY = new Date('2027-01-02T15:00:00Z');
const server = vi.fn<(path: string) => Promise<Response>>();
const gives = (criptico: Criptico | null) => server.mockImplementation(async () => new Response(JSON.stringify({ criptico })));
const asked = () => server.mock.calls.map(([path]) => path);

beforeEach(() => {
  server.mockReset();
  vi.stubGlobal('fetch', server);
  vi.stubGlobal('localStorage', createMemoryStorage());
});
afterEach(() => vi.unstubAllGlobals());

describe('dayCriptico', () => {
  it('asks once a day while the clue is unsolved, and again the next day', async () => {
    gives(clue('2027-01-01'));
    expect((await dayCriptico(NOON))?.id).toBe('example.com:2027-01-01');
    expect((await dayCriptico(NOON))?.id).toBe('example.com:2027-01-01');
    expect(asked()).toEqual(['/api/cripticos']);
    await dayCriptico(NEXT_DAY);
    expect(asked()).toHaveLength(2);
  });

  it('tells the server what has been solved', async () => {
    gives(clue('2027-01-01'));
    await dayCriptico(NOON);
    cripticoSolved('example.com:2027-01-01');
    gives(null);
    expect(await dayCriptico(NOON)).toBeNull();
    expect(asked()[1]).toBe('/api/cripticos?done=example.com%3A2027-01-01');
  });

  it('keeps serving an unsolved clue when the server does not answer', async () => {
    gives(clue('2027-01-01'));
    await dayCriptico(NOON);
    server.mockRejectedValue(new TypeError('offline'));
    expect((await dayCriptico(NEXT_DAY))?.id).toBe('example.com:2027-01-01');
  });

  it('still works where storage is blocked', async () => {
    const blocked = () => {
      throw new Error('blocked');
    };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked });
    gives(clue('2027-01-01'));
    expect((await dayCriptico(NOON))?.answer).toBe('FARO');
    expect(() => cripticoSolved('example.com:2027-01-01')).not.toThrow();
  });
});
