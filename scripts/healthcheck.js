// Quick "is the CRM up and usable" check: run it before a test to rule out a broken instance.
// Start it with run.ps1 health or run.sh health. It only reads and creates nothing.
// Steps, stopping at the first failure:
//   1. GET /public/meta   the server answers (no login needed)
//   2. login              the credentials work
//   3. navigation, config the logged-in API answers
//   4. logout
// k6 exits with a non-zero code when any step fails, so scripts and CI can rely on it.
import { getEnvironment } from '../config/environments.js';
import { smokeThresholds } from '../config/thresholds.js';
import { getPublicMeta } from '../src/api/auth.js';
import { getConfig, getNavigation } from '../src/api/app.js';
import { expectStatus, failOnError } from '../src/lib/checks.js';
import { endSession, getSession } from '../src/lib/session.js';

export const options = {
  scenarios: {
    health: { executor: 'per-vu-iterations', vus: 1, iterations: 1, maxDuration: '2m' },
  },
  thresholds: smokeThresholds,
  tags: { testid: __ENV.TEST_ID || 'none' },
};

export function setup() {
  console.log(`Health check: ${getEnvironment().baseUrl}`);
}

export default async function () {
  await failOnError(healthCheck);
}

async function healthCheck() {
  if (!step('server answers', getPublicMeta(), 'public meta')) {
    return;
  }

  const session = await getSession();
  if (!session) {
    console.error('Health check FAILED at login.');
    return;
  }
  console.log('OK   login');

  const navigationOk = step('navigation', getNavigation(session.headers), 'navigation');
  const configOk = step('config', getConfig(session.headers), 'config');
  endSession();

  if (navigationOk && configOk) {
    console.log('Health check PASSED.');
  }
}

// Checks one response and logs its outcome with the response time.
function step(label, response, checkName) {
  const ok = expectStatus(response, checkName, [200]);
  const time = `${Math.round(response.timings.duration)} ms`;
  if (ok) {
    console.log(`OK   ${label} (${time})`);
  } else {
    console.error(`Health check FAILED at "${label}" (${time}).`);
  }
  return ok;
}
