import exec from 'k6/execution';
import { getEnvironment } from '../../config/environments.js';

// Unique per record: run ID, VU number (unique across all k6 instances), iteration of that VU.
export function uniqueMarker() {
  return `${getEnvironment().testId}-${exec.vu.idInTest}-${exec.vu.iterationInInstance}`;
}

// The name of every record a test creates. The cleanup script searches for it.
export function testName(marker) {
  return `LoadTest ${marker}`;
}

export function testDescription(marker) {
  return `Load test record ${marker}. Safe to delete.`;
}
