import { getRecord } from '../api/records.js';
import { expectStatus, expectTrue, jsonBody } from '../lib/checks.js';
import { logFirst } from '../lib/log.js';
import { pickIds } from '../lib/record-ids.js';
import { getSession } from '../lib/session.js';
import { thinkTime } from '../lib/think-time.js';
import { openFrontPage } from './front-page.js';
import { findModuleWithRecords } from './list-records.js';

// Open a random record of a random module. Only reads.
export async function readRecord() {
  const session = await getSession();
  if (session) {
    openFrontPage(session);
    const module = findModuleWithRecords(session, 'read record');
    if (module) {
      readOne(session, module, pickIds(module, 1)[0]);
    }
  }
  thinkTime(2, 6); // Locust waits 1-3 s after this task, plus its general 1-3 s
}

function readOne(session, module, id) {
  const response = getRecord(session.headers, module, id);
  if (!expectStatus(response, 'read record', [200], module)) {
    return;
  }
  const isSame = jsonBody(response).data?.id === id;
  if (expectTrue(isSame, 'read record', 'returned the requested record', module)) {
    logFirst(`First record read: ${module} ${id}`);
  }
}
