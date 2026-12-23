import { request } from '../lib/http-client.js';

const MODULE = 'Leads';

export function getLeadForm(headers) {
  return request('GET', `/Api/V8/layout/CreateView/${MODULE}/1`, {
    name: 'GET /layout/CreateView/:module',
    module: MODULE,
    headers,
  });
}

export function createLead(headers, attributes) {
  return request('POST', '/Api/V8/module', {
    name: 'POST /module',
    module: MODULE,
    headers,
    body: { data: { type: MODULE, attributes } },
  });
}

// Finds leads whose last name contains the text. %25 is an encoded "%", the CRM's wildcard.
export function searchLeads(headers, text, page) {
  const filter = `filter[last_name][like]=%25${encodeURIComponent(text)}%25`;
  return request(
    'GET',
    `/Api/V8/layout/ListView/${MODULE}/1?page[number]=${page}&page[size]=20&${filter}&timestamp=${Date.now()}`,
    { name: 'GET /layout/ListView/:module?filter', module: MODULE, headers }
  );
}

export function deleteLead(headers, id) {
  return request('DELETE', `/Api/V8/module/${MODULE}/${encodeURIComponent(id)}?timestamp=${Date.now()}`, {
    name: 'DELETE /module/:module/:id',
    module: MODULE,
    headers,
  });
}
