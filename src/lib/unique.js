import exec from 'k6/execution';
import { getEnvironment } from '../../config/environments.js';

// Unique per record: run ID, VU number (unique across all k6 instances), iteration of that VU.
export function uniqueMarker() {
  return `${getEnvironment().testId}-${exec.vu.idInTest}-${exec.vu.iterationInInstance}`;
}
