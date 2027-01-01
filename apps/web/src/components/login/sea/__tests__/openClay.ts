/** For tests that make people: there is no server to fetch the clay from, so it is read from the disk. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { openClay } from '../models/clay';

openClay(new Uint8Array(readFileSync(join(import.meta.dirname, '../models/clay.bin'))).buffer);
