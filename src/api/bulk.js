// Requests that work on several selected records at once.
import { request } from '../lib/http-client.js';

export function getExportDialog(headers, module) {
  return request('GET', `/Api/V8/moreActions?action=export&actionModuleType=${module}&timestamp=${Date.now()}`, {
    name: 'GET /moreActions?action=export',
    module,
    headers,
  });
}

export function exportRecords(headers, module, ids) {
  return request('POST', `/Api/V8/bulkActions/massExport?timestamp=${Date.now()}`, {
    name: 'POST /bulkActions/massExport',
    module,
    headers,
    body: { action: 'export', data: { type: module, id: ids } },
  });
}
