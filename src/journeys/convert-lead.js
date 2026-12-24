import { getConvertForm, submitConversion } from '../api/leads.js';
import { expectStatus, expectTrue, jsonBody } from '../lib/checks.js';
import { logFirst } from '../lib/log.js';
import { getSession } from '../lib/session.js';
import { thinkTime } from '../lib/think-time.js';
import { uniqueMarker } from '../lib/unique.js';
import { layoutFields } from '../payloads/layout.js';
import { buildConversion, CONVERTED_TO } from '../payloads/lead-conversion.js';
import { buildRecord } from '../payloads/record.js';
import { openCreateForm, saveRecord } from './create-record.js';
import { openFrontPage } from './front-page.js';

// Log in (once per VU), open the front page, save a new lead, then convert that lead.
// Every iteration leaves a lead, a contact, an account and an opportunity in the CRM,
// all named "LoadTest <run ID>-...". It never converts a lead that it did not create.
export async function convertLead() {
  const session = await getSession();
  if (session) {
    openFrontPage(session);
    const marker = uniqueMarker();
    const leadId = createLead(session, marker);
    if (leadId) {
      thinkTime(1, 3);
      convert(session, leadId, marker);
    }
  }
  thinkTime(1, 3); // Locust's wait_time; it also slows down retries after a failed login
}

// Returns the new lead's ID, or null when it could not be saved.
function createLead(session, marker) {
  const fields = openCreateForm(session, 'Leads');
  if (!fields) {
    return null;
  }
  const { attributes, problem } = buildRecord(fields, marker);
  if (!expectTrue(!problem, 'create form', 'can be filled in', 'Leads')) {
    console.error(`Leads cannot be created: ${problem}`);
    return null;
  }
  return saveRecord(session, 'Leads', attributes);
}

function convert(session, leadId, marker) {
  const form = getConvertForm(session.headers, leadId);
  if (!expectStatus(form, 'convert form', [200])) {
    return;
  }
  const { conversion, problem } = buildConversion(layoutFields(jsonBody(form)), leadId, marker);
  if (!expectTrue(!problem, 'convert form', 'can be filled in')) {
    console.error(`The lead cannot be converted. ${problem}`);
    return;
  }

  const response = submitConversion(session.headers, leadId, conversion);
  if (!expectStatus(response, 'convert lead', [200, 201])) {
    return;
  }
  // The CRM lists what it created: [{ module, id, name }]
  const created = (jsonBody(response).data?.createdRecords || []).map((record) => record.module);
  const isComplete = CONVERTED_TO.every((module) => created.includes(module));
  if (expectTrue(isComplete, 'convert lead', 'created a contact, an account and an opportunity')) {
    logFirst(`First lead converted: ${leadId}`);
  } else {
    console.error(`The conversion created: ${created.join(', ') || 'nothing'}`);
  }
}
