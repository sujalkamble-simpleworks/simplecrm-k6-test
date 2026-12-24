import exec from 'k6/execution';
import { searchRecords } from '../api/records.js';
import { expectTrue } from '../lib/checks.js';
import { logFirst } from '../lib/log.js';
import { getModules } from '../lib/modules.js';
import { randomInt, shuffle } from '../lib/random.js';
import { rememberIds } from '../lib/record-ids.js';
import { getSession } from '../lib/session.js';
import { thinkTime } from '../lib/think-time.js';
import { buildFilter } from '../payloads/search.js';
import { openFrontPage } from './front-page.js';
import { readIds } from './list-records.js';
import { openSearchPanel } from './search-panel.js';

// The searchable fields per module. As in Locust, each VU opens a module's panel only once.
const fieldsByModule = {};

// Search a random module by a dropdown or a text field. Only reads.
export async function filteredSearch() {
  const session = await getSession();
  if (session) {
    openFrontPage(session);
    searchRandomModule(session);
  }
  thinkTime(4, 9); // Locust waits 3-6 s after this task, plus its general 1-3 s
}

function searchRandomModule(session) {
  for (const module of shuffle(getModules())) {
    if (!fieldsByModule[module]) {
      const fields = openSearchPanel(session, module);
      if (!fields) {
        return; // the panel failed and has been reported
      }
      fieldsByModule[module] = fields;
      if (fields.length === 0 && exec.vu.idInTest === 1) {
        console.warn(`${module} is skipped: k6 found no text or dropdown field in its search panel`);
      }
    }
    if (fieldsByModule[module].length > 0) {
      search(session, module, buildFilter(fieldsByModule[module]));
      return;
    }
  }
  expectTrue(false, 'filtered search', 'at least one module can be searched');
}

function search(session, module, filter) {
  const page = randomInt(1, 3);
  const ids = readIds(searchRecords(session.headers, module, filter, page), 'filtered search', module);
  if (!ids) {
    return;
  }
  // An empty result does not mean that the module is empty, so only remember real IDs.
  if (ids.length > 0) {
    rememberIds(module, ids);
  }
  const { field, operator, value } = filter;
  logFirst(`First search: ${module}, ${field} ${operator} "${value}", page ${page}, ${ids.length} record(s)`);
}
