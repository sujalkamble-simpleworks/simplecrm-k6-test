// Entry point. JOURNEY says what a user does, PROFILE says how much load to apply.
import { getEnvironment } from '../config/environments.js';
import { smoke } from '../config/profiles/smoke.js';
import { access } from './journeys/access.js';
import { viewCalendar } from './journeys/calendar.js';
import { convertLead } from './journeys/convert-lead.js';
import { createRecord } from './journeys/create-record.js';
import { filteredSearch } from './journeys/filtered-search.js';
import { listRecords } from './journeys/list-records.js';
import { massExport } from './journeys/mass-export.js';
import { readRecord } from './journeys/read-record.js';
import { searchPanel } from './journeys/search-panel.js';
import { updateRecord } from './journeys/update-record.js';
import { failOnError } from './lib/checks.js';
import { getModules } from './lib/modules.js';

const JOURNEYS = {
  access,
  calendar: viewCalendar,
  'convert-lead': convertLead,
  'create-record': createRecord,
  'filtered-search': filteredSearch,
  'list-records': listRecords,
  'mass-export': massExport,
  'read-record': readRecord,
  'search-panel': searchPanel,
  'update-record': updateRecord,
};
const NEED_MODULE_LIST = [
  'create-record',
  'filtered-search',
  'list-records',
  'mass-export',
  'read-record',
  'search-panel',
  'update-record',
];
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
  if (NEED_MODULE_LIST.includes(journeyName)) {
    console.log(`Modules: ${getModules().length}`);
  }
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
