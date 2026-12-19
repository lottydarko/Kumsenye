import type { Color } from 'three';
/** Parse `#rrggbb` into raw 0..1 components. */
export declare function parseHex(css: string): [number, number, number];
/**
 * Write a CSS hex colour into `color` as raw component values.
 *
 * Deliberately not `Color.set(hex)`: light colours here multiply baked,
 * display-referred splat colour, so they are used as written. three.js colour
 * management would convert the hex to linear and darken every light.
 */
export declare function applyHexTo(color: Color, css: string): void;
/** A `Color` holding exactly the given component values, with no colour-space conversion. */
export declare function rawColor(color: Color, r: number, g: number, b: number): Color;
