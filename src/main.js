// Entry point. JOURNEY says what a user does, PROFILE says how much load to apply.
import { getEnvironment } from '../config/environments.js';
import { smoke } from '../config/profiles/smoke.js';
import { access } from './journeys/access.js';
import { createLead } from './journeys/create-lead.js';
import { failOnError } from './lib/checks.js';

const JOURNEYS = { access, 'create-lead': createLead };
const PROFILES = { smoke };

// The defaults are the safest choice: one user who creates nothing.
const journeyName = __ENV.JOURNEY || 'access';
const profileName = __ENV.PROFILE || 'smoke';
const journey = choose(JOURNEYS, journeyName, 'JOURNEY');

export const options = {
  ...choose(PROFILES, profileName, 'PROFILE'),
  tags: { testid: __ENV.TEST_ID || 'none' },
};

// Runs before any VU starts. An error here stops the test with nothing sent.
export function setup() {
  const { baseUrl, testId } = getEnvironment();
  console.log(`Target: ${baseUrl} | journey: ${journeyName} | profile: ${profileName} | run ID: ${testId}`);
}

export default async function () {
  await failOnError(journey);
}

function choose(choices, name, variable) {
  if (!Object.keys(choices).includes(name)) {
    throw new Error(`${variable}="${name}" does not exist. Use one of: ${Object.keys(choices).join(', ')}`);
  }
  return choices[name];
}
