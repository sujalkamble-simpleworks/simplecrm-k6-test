// Finds the records created by one test run and, only when asked, deletes them.
// Start it with run.ps1 cleanup or run.sh cleanup. TEST_ID is the run to clean up.
import { sleep } from 'k6';
import { getEnvironment } from '../config/environments.js';
import { smokeThresholds } from '../config/thresholds.js';
import { deleteRecord, getCreateForm, searchRecords } from '../src/api/records.js';
import { expectStatus, expectTrue, failOnError, jsonBody } from '../src/lib/checks.js';
import { getAllModules } from '../src/lib/modules.js';
import { endSession, getSession } from '../src/lib/session.js';
import { testName } from '../src/lib/unique.js';
import { layoutFields, layoutRecords } from '../src/payloads/layout.js';
import { nameField } from '../src/payloads/record.js';

const DELETE = __ENV.CLEANUP_DELETE === 'yes';

export const options = {
  scenarios: {
    cleanup: { executor: 'per-vu-iterations', vus: 1, iterations: 1, maxDuration: '1h' },
  },
  thresholds: smokeThresholds,
  tags: { testid: `cleanup-${__ENV.TEST_ID || 'none'}` },
};

export function setup() {
  const { baseUrl, testId } = getEnvironment();
  console.log(`Target: ${baseUrl} | run to clean up: ${testId} | mode: ${DELETE ? 'DELETE' : 'list only'}`);
  console.log(`Modules to search: ${getAllModules().length}`); // stops here when there is no module list
}

export default async function () {
  await failOnError(async () => {
    const session = await getSession();
    if (session) {
      cleanUp(session.headers, getEnvironment().testId);
      endSession();
    }
  });
}

function cleanUp(headers, runId) {
  // Search every module, because any journey may have created records in it.
  const found = getAllModules().flatMap((module) => {
    const nameKey = findNameField(headers, module);
    const ids = nameKey && findRecords(headers, module, nameKey, runId);
    if (!ids) {
      console.error(`${module} could not be searched, so nothing will be deleted there.`);
      return [];
    }
    return ids.length > 0 ? [{ module, nameKey, ids }] : [];
  });
  console.log(`Found ${describe(found)} from run ${runId}`);
  if (found.length === 0) {
    return;
  }
  if (!DELETE) {
    if (found.some(({ ids }) => ids.length >= 19)) {
      console.log('There may be more: the CRM leaves one record out of every full page of 20.');
    }
    console.log('Nothing was deleted. Run again with the delete option to delete them.');
    return;
  }

  const deleted = found.map((group) => ({ module: group.module, ids: deleteAll(headers, group, runId) }));
  console.log(`Deleted ${describe(deleted)}`);
}

// Deletes the records of one module and returns the IDs that were deleted.
function deleteAll(headers, { module, nameKey, ids }, runId) {
  const deleted = [];
  let left = ids;
  // The CRM leaves one record out of every full page, so search again until nothing is left.
  while (left && left.length > 0) {
    const done = left.filter((id) =>
      expectStatus(waitOutRateLimit(() => deleteRecord(headers, module, id)), 'delete record', [200, 204], module)
    );
    deleted.push(...done);
    left = findRecords(headers, module, nameKey, runId);
    if (done.length === 0 || left?.some((id) => deleted.includes(id))) {
      break; // the CRM refused all of them, or still shows records that it said it deleted
    }
  }
  if (left) {
    expectTrue(left.length === 0, 'after delete', 'no test records are left', module);
  }
  return deleted;
}

// Finds the run's records in one module, then clears the search. The CRM remembers the last search of
// each user and applies it to every list they open, so without this the user would see an empty list.
function findRecords(headers, module, nameKey, runId) {
  const ids = findIds(headers, module, nameKey, runId);
  const everything = { field: nameKey, operator: 'like', value: '' };
  const response = waitOutRateLimit(() => searchRecords(headers, module, everything, 1));
  expectStatus(response, 'clear the search', [200], module);
  return ids;
}

// The name is stored in a different field per module, so look it up in the module's own form.
function findNameField(headers, module) {
  const response = waitOutRateLimit(() => getCreateForm(headers, module));
  if (!expectStatus(response, 'create form', [200], module)) {
    return null;
  }
  const field = nameField(layoutFields(jsonBody(response)));
  return expectTrue(field, 'create form', 'has a name field', module) ? field : null;
}

// Returns the IDs of the run's records in one module, or null when the result cannot be trusted.
function findIds(headers, module, nameKey, runId) {
  const term = testName(runId); // "LoadTest <run ID>"
  const filter = { field: nameKey, operator: 'like', value: term };
  const exactName = new RegExp(`${term}-\\d+-\\d+(?![\\d-])`);
  const ids = new Set();

  for (let page = 1; ; page += 1) {
    const response = waitOutRateLimit(() => searchRecords(headers, module, filter, page));
    if (!expectStatus(response, 'search records', [200], module)) {
      return null;
    }
    const records = layoutRecords(jsonBody(response));
    if (!expectTrue(records, 'search records', 'returned a list', module)) {
      return null;
    }
    // If the CRM ignored the filter, this list would contain real records. Trust none of it.
    const allMatch = records.every((record) => record?.id && exactName.test(JSON.stringify(record)));
    if (!expectTrue(allMatch, 'search records', 'every result belongs to this run', module)) {
      return null;
    }

    const countBefore = ids.size;
    records.forEach((record) => ids.add(record.id));
    if (ids.size === countBefore) {
      return [...ids]; // an empty page, or one we have already seen
    }
  }
}

// For example "2 test record(s) (Leads 1, Contacts 1)".
function describe(groups) {
  const total = groups.reduce((sum, { ids }) => sum + ids.length, 0);
  const perModule = groups.map(({ module, ids }) => `${module} ${ids.length}`).join(', ');
  return `${total} test record(s)${perModule ? ` (${perModule})` : ''}`;
}

// The CRM allows only a few quick requests, so wait as long as it asks and try again.
function waitOutRateLimit(send) {
  let response = send();
  for (let attempt = 1; attempt <= 5 && response.status === 429; attempt += 1) {
    sleep(Number(response.headers['Retry-After']) || 10);
    response = send();
  }
  return response;
}
