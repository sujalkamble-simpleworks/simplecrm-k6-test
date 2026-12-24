// Requests that only exist for leads. Everything else is in records.js.
import { request } from '../lib/http-client.js';

const MODULE = 'Leads';

export function getConvertForm(headers, id) {
  return request('GET', `/Api/V8/layout/ConvertLead/${MODULE}/${encodeURIComponent(id)}?timestamp=${Date.now()}`, {
    name: 'GET /layout/ConvertLead/:id',
    module: MODULE,
    headers,
  });
}

export function submitConversion(headers, id, conversion) {
  return request('POST', `/Api/V8/layout/setConvertLead/${MODULE}/${encodeURIComponent(id)}?timestamp=${Date.now()}`, {
    name: 'POST /layout/setConvertLead/:id',
    module: MODULE,
    headers,
    body: { data: conversion },
  });
}
