import { createContext, useContext } from 'react';

export interface Glide {
  /** Call it in the same handler as a change that pushes what is around it: that glides to its new place instead of jumping. */
  glide: () => void;
  /** True while the frame that change was drawn in is being set off. */
  gliding: boolean;
  /** How many glides have been asked for: what is not measured all the time is measured when this changes. */
  asked: number;
}

/** Without a provider (a piece on its own, as in its tests) nothing glides. */
export const GlideContext = createContext<Glide>({ glide: () => undefined, gliding: false, asked: 0 });

export const useGlide = () => useContext(GlideContext);
