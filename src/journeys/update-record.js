import { patchRecord } from '../api/records.js';
import { expectStatus, expectTrue, jsonBody } from '../lib/checks.js';
import { logFirst } from '../lib/log.js';
import { shuffle } from '../lib/random.js';
import { getSession } from '../lib/session.js';
import { thinkTime } from '../lib/think-time.js';
import { buildRecord } from '../payloads/record.js';
import { createTestRecord, usableModules } from './create-record.js';
import { openFrontPage } from './front-page.js';

// One record per module, created by this VU. Only these are ever updated.
const ownRecords = {};

// Update a record of a random module. The first time a module is picked, a test record is created there.
// Locust updates any record it finds in the CRM, so it overwrites real data.
export async function updateRecord() {
  const session = await getSession();
  if (session) {
    openFrontPage(session);
    const record = getOwnRecord(session);
    if (record) {
      change(session, record);
    }
  }
  thinkTime(6, 13); // Locust waits 5-10 s after this task, plus its general 1-3 s
}

function getOwnRecord(session) {
  const modules = shuffle(usableModules());
  if (ownRecords[modules[0]]) {
    return ownRecords[modules[0]];
  }
  const created = createTestRecord(session, modules);
  if (!created) {
    return null;
  }
  // Keep only what is needed to fill in the form again, because every VU has its own copy.
  const fields = created.fields.map(({ name, type, required, options }) => ({ name, type, required, options }));
  ownRecords[created.module] = { ...created, fields, updates: 0 };
  thinkTime(1, 3);
  return ownRecords[created.module];
}

// Like Locust, fills in the whole form with new values. The name stays the same, so cleanup can find it.
function change(session, record) {
  const { module, id, fields, marker } = record;
  const { attributes } = buildRecord(fields, marker);
  record.updates += 1;
  if (attributes.description !== undefined) {
    attributes.description += ` Update ${record.updates}.`;
  }

  const response = patchRecord(session.headers, module, id, attributes);
  const isUpdated =
    expectStatus(response, 'update record', [200, 201], module) &&
    expectTrue(jsonBody(response).data?.id === id, 'update record', 'returned the same record', module);
  if (isUpdated) {
    logFirst(`First record updated: ${module} ${id}`);
  } else {
    delete ownRecords[module]; // it may be gone, so create a new one next time
  }
}
