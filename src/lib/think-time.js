import { sleep } from 'k6';

// Pauses for a random time, like a user reading or typing.
export function thinkTime(minSeconds, maxSeconds) {
  sleep(minSeconds + Math.random() * (maxSeconds - minSeconds));
}
