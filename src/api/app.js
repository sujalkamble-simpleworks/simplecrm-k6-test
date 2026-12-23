import { request } from '../lib/http-client.js';

export function getNavigation(headers) {
  return request('GET', '/Api/V8/navigation', { name: 'GET /navigation', headers });
}

export function getConfig(headers) {
  return request('GET', '/Api/V8/meta/config', { name: 'GET /meta/config', headers });
}
