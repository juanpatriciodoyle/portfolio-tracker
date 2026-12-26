/**
 * How Home was arranged last time on this device, so the page opens that way: what came first and the order of its
 * sections. Kept for one person at a time and forgotten at sign-out: it says something about them. A convenience:
 * nothing breaks when it cannot be kept.
 */
import { z } from 'zod';
import { HOME_SECTIONS, type HomeSection } from '../contracts';
import { ARRANGEMENTS, type Arrangement } from './arrangement';

const FIRST_KEY = 'home.first';
const ORDER_KEY = 'home.order';

const firstSchema = z.object({ user: z.string(), first: z.enum(ARRANGEMENTS) });
const orderSchema = z.object({ user: z.string(), order: z.array(z.enum(HOME_SECTIONS)) });

function read<Stored extends { user: string }>(key: string, schema: z.ZodType<Stored>, userId: string): Stored | null {
  try {
    const stored = schema.safeParse(JSON.parse(localStorage.getItem(key) ?? 'null'));
    return stored.success && stored.data.user === userId ? stored.data : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private window or blocked storage: the next visit simply works it out again */
  }
}

export const readArrangement = (userId: string): Arrangement | null => read(FIRST_KEY, firstSchema, userId)?.first ?? null;
export const storeArrangement = (userId: string, first: Arrangement): void => write(FIRST_KEY, { user: userId, first });
export const readOrder = (userId: string): HomeSection[] | null => read(ORDER_KEY, orderSchema, userId)?.order ?? null;
/** `null`: the person has not moved anything, so nothing is kept. */
export const storeOrder = (userId: string, order: HomeSection[] | null): void => write(ORDER_KEY, order && { user: userId, order });

export function forgetArrangement(): void {
  write(FIRST_KEY, null);
  write(ORDER_KEY, null);
}
