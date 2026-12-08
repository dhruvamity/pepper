/** Colour helpers from the shared widget kit. They take any CSS colour, tokens included. */

/** Mix a colour into another (transparent by default), in OKLab. */
export const mix = (c: string, pct: number, base = "transparent") => `color-mix(in oklab, ${c} ${pct}%, ${base})`;
