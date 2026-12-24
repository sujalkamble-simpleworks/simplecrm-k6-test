import { getSearchPanel } from '../api/records.js';
import { expectStatus, expectTrue, jsonBody } from '../lib/checks.js';
import { logFirst } from '../lib/log.js';
import { getModules } from '../lib/modules.js';
import { pick } from '../lib/random.js';
import { getSession } from '../lib/session.js';
import { thinkTime } from '../lib/think-time.js';
import { searchableFields } from '../payloads/search.js';
import { openFrontPage } from './front-page.js';

// Open the search panel of a random module without searching. Only reads.
export async function searchPanel() {
  const session = await getSession();
  if (session) {
    openFrontPage(session);
    openSearchPanel(session, pick(getModules()));
  }
  thinkTime(3, 8); // Locust waits 2-5 s after this task, plus its general 1-3 s
}

// Returns the fields k6 can search, or null when the panel could not be read.
export function openSearchPanel(session, module) {
  const response = getSearchPanel(session.headers, module);
  if (!expectStatus(response, 'search panel', [200], module)) {
    return null;
  }
  const body = jsonBody(response);
  if (!expectTrue(body.data, 'search panel', 'returned data', module)) {
    return null;
  }
  const fields = searchableFields(body);
  logFirst(`First search panel opened: ${module}, ${fields.length} searchable field(s)`);
  return fields;
}
