import { getRecordList } from '../api/records.js';
import { expectStatus, expectTrue, jsonBody } from '../lib/checks.js';
import { logFirst } from '../lib/log.js';
import { getModules } from '../lib/modules.js';
import { pick, randomInt, shuffle } from '../lib/random.js';
import { countIds, rememberIds } from '../lib/record-ids.js';
import { getSession } from '../lib/session.js';
import { thinkTime } from '../lib/think-time.js';
import { layoutRecords } from '../payloads/layout.js';
import { openFrontPage } from './front-page.js';

// Open one of the first five pages of a random module's list. Only reads.
export async function listRecords() {
  const session = await getSession();
  if (session) {
    openFrontPage(session);
    openList(session, pick(getModules()), randomInt(1, 5));
  }
  thinkTime(3, 7); // Locust waits 2-4 s after this task, plus its general 1-3 s
}

// Returns a random module that has records, or null when there is none or a list failed.
// Locust collects the IDs of every module when a user starts, which floods the CRM during ramp-up.
// Here a module's list is opened only the first time that module is picked.
export function findModuleWithRecords(session, step) {
  for (const module of shuffle(getModules())) {
    if (countIds(module) === null && !openList(session, module, 1)) {
      return null; // the list failed and has been reported
    }
    if (countIds(module) > 0) {
      return module;
    }
  }
  expectTrue(false, step, 'at least one module has records');
  return null;
}

// Opens a list page and remembers the IDs on it. Returns false when the page could not be read.
export function openList(session, module, page) {
  const ids = readIds(getRecordList(session.headers, module, page), 'list records', module);
  if (!ids) {
    return false;
  }
  // An empty later page does not mean that the module is empty.
  if (ids.length > 0 || page === 1) {
    rememberIds(module, ids);
  }
  logFirst(`First list opened: ${module}, page ${page}, ${ids.length} record(s)`);
  return true;
}

// Returns the record IDs of a list or search response, or null when it could not be read.
export function readIds(response, step, module) {
  if (!expectStatus(response, step, [200], module)) {
    return null;
  }
  const records = layoutRecords(jsonBody(response));
  if (!expectTrue(records, step, 'returned a list', module)) {
    return null;
  }
  return records.map((record) => record?.id).filter(Boolean);
}
