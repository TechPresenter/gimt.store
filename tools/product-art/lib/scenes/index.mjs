import art from './art.mjs';
import books from './books.mjs';
import office from './office.mjs';
import stem from './stem.mjs';
import stationery from './stationery.mjs';
import electronics from './electronics.mjs';
import essentials from './essentials.mjs';
import { fallback } from './fallback.mjs';

const SCENES = { ...books, ...stationery, ...art, ...essentials, ...electronics, ...stem, ...office };
export const isKnown = (kind) => Object.hasOwn(SCENES, kind);

/** Builds the { parts, view } of a product; unknown kinds become a labelled box. The name lets a kind pick its variant. */
export const scene = (art, name) => (isKnown(art.kind) ? SCENES[art.kind]({ ...art, name }) : fallback(art, name));
