// Finds the leads created by one test run and, only when asked, deletes them.
// Start it with run.ps1 cleanup or run.sh cleanup. TEST_ID is the run to clean up.
import { sleep } from 'k6';
import { getEnvironment } from '../config/environments.js';
import { smokeThresholds } from '../config/thresholds.js';
import { deleteLead, searchLeads } from '../src/api/leads.js';
import { expectStatus, expectTrue, failOnError, jsonBody } from '../src/lib/checks.js';
import { endSession, getSession } from '../src/lib/session.js';
import { listRecords } from '../src/payloads/layout.js';
import { leadName } from '../src/payloads/lead.js';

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
  const ids = findLeads(headers, runId);
  if (ids === null) {
    console.error('Stopped. Nothing was deleted.');
    return;
  }
  console.log(`Found ${ids.length} test lead(s) from run ${runId}.${ids.length ? ` First ID: ${ids[0]}` : ''}`);
  if (ids.length === 0) {
    return;
  }
  if (!DELETE) {
    console.log('Nothing was deleted. Run again with the delete option to delete them.');
    return;
  }

  const deleted = ids.filter((id) =>
    expectStatus(waitOutRateLimit(() => deleteLead(headers, id)), 'delete lead', [200, 204])
  );
  console.log(`Deleted ${deleted.length} of ${ids.length} lead(s).`);

  const left = findLeads(headers, runId);
  if (left !== null) {
    expectTrue(left.length === 0, 'after delete', 'no test leads are left');
  }
}

// Returns the IDs of all leads from the run, or null when the result cannot be trusted.
function findLeads(headers, runId) {
  const term = leadName(runId); // "LoadTest <run ID>"
  const exactName = new RegExp(`${term}-\\d+-\\d+(?![\\d-])`);
  const ids = new Set();

  for (let page = 1; ; page += 1) {
    const response = waitOutRateLimit(() => searchLeads(headers, term, page));
    if (!expectStatus(response, 'search leads', [200])) {
      return null;
    }
    const records = listRecords(jsonBody(response));
    if (!expectTrue(records, 'search leads', 'returned a list')) {
      return null;
    }
    // If the CRM ignored the filter, this list would contain real leads. Trust none of it.
    const allMatch = records.every((record) => record?.id && exactName.test(JSON.stringify(record)));
    if (!expectTrue(allMatch, 'search leads', 'every result belongs to this run')) {
      return null;
    }

    const countBefore = ids.size;
    records.forEach((record) => ids.add(record.id));
    if (ids.size === countBefore) {
      return [...ids]; // an empty page, or one we have already seen
    }
  }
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
