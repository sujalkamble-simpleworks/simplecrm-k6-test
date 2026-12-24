import exec from 'k6/execution';

// Logs only in the first iteration of the whole test, so that a load test does not flood the output.
export function logFirst(message) {
  if (exec.scenario.iterationInTest === 0) {
    console.log(message);
  }
}
