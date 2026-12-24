import exec from 'k6/execution';
import { getCreateForm, postRecord } from '../api/records.js';
import { expectStatus, expectTrue, jsonBody } from '../lib/checks.js';
import { logFirst } from '../lib/log.js';
import { getModules } from '../lib/modules.js';
import { shuffle } from '../lib/random.js';
import { getSession } from '../lib/session.js';
import { thinkTime } from '../lib/think-time.js';
import { uniqueMarker } from '../lib/unique.js';
import { layoutFields } from '../payloads/layout.js';
import { buildRecord } from '../payloads/record.js';
import { openFrontPage } from './front-page.js';

// Modules whose form k6 cannot fill in. Each VU finds them once and then leaves them out.
const skipped = new Set();

// Open the create form of a random module and save one record in it.
export async function createRecord() {
  const session = await getSession();
  if (session) {
    openFrontPage(session);
    createTestRecord(session, shuffle(usableModules()));
  }
  thinkTime(9, 18); // Locust waits 8-15 s after this task, plus its general 1-3 s
}

// The modules to test, without the ones whose form this VU could not fill in.
export function usableModules() {
  return getModules().filter((module) => !skipped.has(module));
}

// Saves a record in the first of these modules whose form k6 can fill in.
// Returns { module, id, fields, marker }, or null when it failed. The failure has then been reported.
export function createTestRecord(session, modules) {
  const marker = uniqueMarker();
  for (const module of modules) {
    const fields = openCreateForm(session, module);
    if (!fields) {
      return null;
    }
    const { attributes, problem } = buildRecord(fields, marker);
    if (!problem) {
      const id = saveRecord(session, module, attributes);
      return id ? { module, id, fields, marker } : null;
    }
    skipped.add(module);
    if (exec.vu.idInTest === 1) {
      console.warn(`${module} is skipped: ${problem}`);
    }
  }
  expectTrue(false, 'create record', 'at least one module can be filled in');
  return null;
}

// Returns the fields of the module's create form, or null when it could not be read.
export function openCreateForm(session, module) {
  const response = getCreateForm(session.headers, module);
  if (!expectStatus(response, 'create form', [200], module)) {
    return null;
  }
  const fields = layoutFields(jsonBody(response));
  return expectTrue(fields.length > 0, 'create form', 'returned fields', module) ? fields : null;
}

// Returns the new record's ID, or null when it could not be saved.
export function saveRecord(session, module, attributes) {
  const response = postRecord(session.headers, module, attributes);
  if (!expectStatus(response, 'create record', [201], module)) {
    return null;
  }
  const id = jsonBody(response).data?.id;
  if (!expectTrue(id, 'create record', 'returned an id', module)) {
    return null;
  }
  logFirst(`First record created: ${module} ${id}`);
  return id;
}
