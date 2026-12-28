import exec from 'k6/execution';
import { createLead as postLead, getLeadForm } from '../api/leads.js';
import { expectStatus, expectTrue, jsonBody } from '../lib/checks.js';
import { getSession } from '../lib/session.js';
import { thinkTime } from '../lib/think-time.js';
import { uniqueMarker } from '../lib/unique.js';
import { layoutFields } from '../payloads/layout.js';
import { buildLead } from '../payloads/lead.js';
import { openFrontPage } from './front-page.js';

// Log in (once per VU), open the front page, open the lead form, save a new lead.
// Every iteration leaves one lead in the CRM, named "LoadTest <run ID>-...".
export async function createLead() {
  const session = await getSession();
  if (session) {
    openFrontPage(session);
    submitLead(session);
  }
  thinkTime(1, 3); // Locust's wait_time; it also slows down retries after a failed login
}

// Opens the lead form, fills it in and saves it. A failed step is logged and ends the iteration.
function submitLead(session) {
  const form = getLeadForm(session.headers);
  if (!expectStatus(form, 'lead form', [200])) {
    return;
  }

  // Fill in every field the form offers. The run marker goes into last_name.
  const lead = buildLead(layoutFields(jsonBody(form)), uniqueMarker());
  if (!expectTrue(lead, 'lead form', 'has a last_name field')) {
    return;
  }

  // Save it and check that the CRM returned an id. Only the run's first lead is logged.
  const response = postLead(session.headers, lead);
  if (!expectStatus(response, 'create lead', [201])) {
    return;
  }
  const id = jsonBody(response).data?.id;
  if (expectTrue(id, 'create lead', 'returned an id') && exec.scenario.iterationInTest === 0) {
    console.log(`First lead created: id ${id}, last name "${lead.last_name}"`);
  }
}
