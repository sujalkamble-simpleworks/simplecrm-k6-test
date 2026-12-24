import { exportRecords, getExportDialog } from '../api/bulk.js';
import { expectStatus, expectTrue, jsonBody } from '../lib/checks.js';
import { logFirst } from '../lib/log.js';
import { randomInt } from '../lib/random.js';
import { pickIds } from '../lib/record-ids.js';
import { getSession } from '../lib/session.js';
import { thinkTime } from '../lib/think-time.js';
import { openFrontPage } from './front-page.js';
import { findModuleWithRecords } from './list-records.js';

// Select 1 to 5 records of a random module and export them. The exported records do not change.
// The CRM does not return the file. It returns a new record that looks like a notification for the user,
// so the file is probably made in the background, and its time is not part of the response time.
export async function massExport() {
  const session = await getSession();
  if (session) {
    openFrontPage(session);
    const module = findModuleWithRecords(session, 'mass export');
    if (module) {
      exportFrom(session, module);
    }
  }
  thinkTime(5, 11); // Locust waits 4-8 s after this task, plus its general 1-3 s
}

function exportFrom(session, module) {
  if (!expectStatus(getExportDialog(session.headers, module), 'export dialog', [200], module)) {
    return;
  }
  const ids = pickIds(module, randomInt(1, 5));
  const response = exportRecords(session.headers, module, ids);
  const isAccepted =
    expectStatus(response, 'mass export', [200, 201], module) &&
    expectTrue(jsonBody(response).data?.id, 'mass export', 'returned an id', module);
  if (isAccepted) {
    logFirst(`First export: ${ids.length} record(s) of ${module}`);
  }
}
