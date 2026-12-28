import { smokeThresholds } from '../thresholds.js';

// One user, one pass: proves that a journey works. Not a performance test.
export const smoke = {
  scenarios: {
    // Each VU runs the journey `iterations` times. maxDuration stops a stuck run.
    smoke: {
      executor: 'per-vu-iterations',
      vus: 1,
      iterations: 1,
      maxDuration: '2m',
    },
  },
  thresholds: smokeThresholds,
};
