export function randomInt(min, max) {
  return min + Math.floor(Math.random() * (max - min + 1));
}

// A random item, or null when the list is empty.
export function pick(list) {
  return list.length > 0 ? list[randomInt(0, list.length - 1)] : null;
}

// A copy of the list in random order.
export function shuffle(list) {
  const copy = [...list];
  for (let last = copy.length - 1; last > 0; last -= 1) {
    const other = randomInt(0, last);
    [copy[last], copy[other]] = [copy[other], copy[last]];
  }
  return copy;
}
