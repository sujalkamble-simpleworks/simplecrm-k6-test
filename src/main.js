// Entry point. JOURNEY says what a user does, PROFILE says how much load to apply.
import exec from 'k6/execution';
import { Trend } from 'k6/metrics';
import { getEnvironment } from '../config/environments.js';
import { capacityProfiles, describeLoad, SECONDS_PER_TASK } from '../config/profiles/capacity.js';
import { light } from '../config/profiles/light.js';
import { smoke } from '../config/profiles/smoke.js';
import { measureEveryApi } from '../config/thresholds.js';
import { access } from './journeys/access.js';
import { viewCalendar } from './journeys/calendar.js';
import { convertLead } from './journeys/convert-lead.js';
import { createRecord } from './journeys/create-record.js';
import { filteredSearch } from './journeys/filtered-search.js';
import { listRecords } from './journeys/list-records.js';
import { massExport } from './journeys/mass-export.js';
import { mixed } from './journeys/mixed.js';
import { readRecord } from './journeys/read-record.js';
import { searchPanel } from './journeys/search-panel.js';
import { updateRecord } from './journeys/update-record.js';
import { failOnError } from './lib/checks.js';
import { getModules } from './lib/modules.js';
import { endSession, getSession } from './lib/session.js';
import { summarize } from './lib/summary.js';

const JOURNEYS = {
  access,
  calendar: viewCalendar,
  'convert-lead': convertLead,
  'create-record': createRecord,
  'filtered-search': filteredSearch,
  'list-records': listRecords,
  'mass-export': massExport,
  mixed,
  'read-record': readRecord,
  'search-panel': searchPanel,
  'update-record': updateRecord,
};
const NEED_MODULE_LIST = [
  'create-record',
  'filtered-search',
  'list-records',
  'mass-export',
  'mixed',
  'read-record',
  'search-panel',
  'update-record',
];
const PROFILES = { smoke, light, ...capacityProfiles };

// The defaults are the safest choice: one user who creates nothing.
const profileName = __ENV.PROFILE || 'smoke';
const journeyName = __ENV.JOURNEY || 'access';
const profile = choose(PROFILES, profileName, 'PROFILE');
const journey = choose(JOURNEYS, journeyName, 'JOURNEY');
const isCapacityTest = profileName in capacityProfiles;
if (isCapacityTest && !SECONDS_PER_TASK[journeyName]) {
  // `access` would only flood the login.
  throw new Error(`PROFILE="${profileName}" needs one of these journeys: ${Object.keys(SECONDS_PER_TASK).join(', ')}`);
}

export const options = {
  ...profile,
  thresholds: { ...profile.thresholds, ...measureEveryApi },
  tags: { testid: __ENV.TEST_ID || 'none' },
};

// The live dashboard of k6 2.4.0 goes blank when it updates before the first iteration has finished.
// One empty value in this built-in metric prevents that. It makes the shortest iteration in the report 0.
const firstIteration = __ENV.K6_WEB_DASHBOARD === 'true' ? new Trend('iteration_duration', true) : null;

// Runs before any VU starts. An error here stops the test with nothing sent.
export async function setup() {
  const { baseUrl, testId } = getEnvironment();
  console.log(`Target: ${baseUrl} | journey: ${journeyName} | profile: ${profileName} | run ID: ${testId}`);
  if (NEED_MODULE_LIST.includes(journeyName)) {
    console.log(`Modules: ${getModules().length}`);
  }
  if (isCapacityTest) {
    if (__ENV.LOAD_TEST_ALLOWED !== 'yes') {
      throw new Error(
        `The ${profileName} profile puts heavy load on an instance. When the people who run it agree, ` +
          'add LOAD_TEST_ALLOWED=yes to its settings file. No request was sent.'
      );
    }
    console.log(describeLoad(profileName));
  }
  if (profileName !== 'smoke') {
    // Try the login once, so that a wrong password is not sent by every user.
    if (!(await getSession())) {
      exec.test.abort('The login failed, so the test did not start.');
    }
    endSession();
  }
  firstIteration?.add(0);
}

export default async function () {
  await failOnError(journey);
}

// Replaces the summary that k6 prints at the end.
export function handleSummary(data) {
  return summarize(data, { testId: __ENV.TEST_ID, journey: journeyName, profile: profileName });
}

function choose(choices, name, variable) {
  if (!Object.keys(choices).includes(name)) {
    throw new Error(`${variable}="${name}" does not exist. Use one of: ${Object.keys(choices).join(', ')}`);
  }
  return choices[name];
}
