import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadClay, sculpted } from '../models/clay';

/** A clay file with nobody in it: four letters, the header's length, then the header. */
function empty(): ArrayBuffer {
  const header = new TextEncoder().encode('{"people":{}}');
  const file = new Uint8Array(8 + header.length + 3);
  new DataView(file.buffer).setUint32(4, header.length, true);
  file.set(header, 8);
  return file.buffer;
}

describe('the clay', () => {
  afterEach(() => vi.unstubAllGlobals());

  // In this order: once opened, it stays opened.
  it('is not there until it has been fetched, and a refusal is an error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 404 }));
    await expect(loadClay()).rejects.toThrow('404');
    expect(() => sculpted('father')).toThrow('not been loaded');
  });

  it('is fetched once, as a file of its own', async () => {
    const fetched = vi.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => empty() });
    vi.stubGlobal('fetch', fetched);
    await loadClay();
    await loadClay();
    expect(fetched).toHaveBeenCalledTimes(1);
    expect(fetched.mock.calls[0]![0]).toMatch(/clay\.bin/);
    expect(sculpted('father')).toBeUndefined();
  });
});
