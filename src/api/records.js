// Requests that work the same way for every CRM module.
import { request } from '../lib/http-client.js';

const PAGE_SIZE = 20; // Locust's CRM_HARVEST_PAGE_SIZE default

export function getRecordList(headers, module, page) {
  return request(
    'GET',
    `/Api/V8/layout/ListView/${module}/1?page[number]=${page}&page[size]=${PAGE_SIZE}&timestamp=${Date.now()}`,
    { name: 'GET /layout/ListView/:module', module, headers }
  );
}

export function getRecord(headers, module, id) {
  return request('GET', `/Api/V8/module/${module}/${encodeURIComponent(id)}`, {
    name: 'GET /module/:module/:id',
    module,
    headers,
  });
}

export function getCreateForm(headers, module) {
  return request('GET', `/Api/V8/layout/CreateView/${module}/1`, {
    name: 'GET /layout/CreateView/:module',
    module,
    headers,
  });
}

export function postRecord(headers, module, attributes) {
  return request('POST', '/Api/V8/module', {
    name: 'POST /module',
    module,
    headers,
    body: { data: { type: module, attributes } },
  });
}

export function patchRecord(headers, module, id, attributes) {
  return request('PATCH', '/Api/V8/module', {
    name: 'PATCH /module',
    module,
    headers,
    body: { data: { type: module, id, attributes } },
  });
}

export function getSearchPanel(headers, module) {
  return request('GET', `/Api/V8/modules/${module}/views/search?timestamp=${Date.now()}`, {
    name: 'GET /modules/:module/views/search',
    module,
    headers,
  });
}

// filter is { field, operator, value }. "eq" finds the exact value, "like" finds text that contains it.
export function searchRecords(headers, module, { field, operator, value }, page) {
  // %25 is an encoded "%", the CRM's wildcard.
  const encoded = operator === 'like' ? `%25${encodeURIComponent(value)}%25` : encodeURIComponent(value);
  const filter = `filter[${field}][${operator}]=${encoded}`;
  return request(
    'GET',
    `/Api/V8/layout/ListView/${module}/1?page[number]=${page}&page[size]=${PAGE_SIZE}&${filter}&timestamp=${Date.now()}`,
    { name: 'GET /layout/ListView/:module?filter', module, headers }
  );
}

// The CRM remembers each user's last search and applies it to every list they open later.
// A search for everything replaces it, so the lists are complete again.
export function clearSearch(headers, module, nameKey) {
  return searchRecords(headers, module, { field: nameKey, operator: 'like', value: '' }, 1);
}

export function deleteRecord(headers, module, id) {
  return request('DELETE', `/Api/V8/module/${module}/${encodeURIComponent(id)}?timestamp=${Date.now()}`, {
    name: 'DELETE /module/:module/:id',
    module,
    headers,
  });
}
