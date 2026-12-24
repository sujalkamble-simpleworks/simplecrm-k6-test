import { shuffle } from './random.js';

// IDs of existing records, collected from the lists a user opens. Each VU has its own copy.
const MAX_PER_MODULE = 200; // keeps memory small in long runs
const idsByModule = {};

export function rememberIds(module, ids) {
  const known = idsByModule[module] || [];
  idsByModule[module] = [...new Set([...ids, ...known])].slice(0, MAX_PER_MODULE);
}

// The number of known records, or null when no list of this module has been opened yet.
export function countIds(module) {
  return module in idsByModule ? idsByModule[module].length : null;
}

// Up to `count` different known records, in random order.
export function pickIds(module, count) {
  return shuffle(idsByModule[module] || []).slice(0, count);
}
