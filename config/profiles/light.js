import { loadThresholds } from '../thresholds.js';

// A few users for a few minutes, for example to watch the live dashboard. Not a capacity test.
export const light = {
  scenarios: {
    light: {
      executor: 'constant-vus',
      vus: 3,
      duration: '3m',
    },
  },
  thresholds: loadThresholds,
};
