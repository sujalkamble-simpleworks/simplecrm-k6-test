// Requests the CRM's front page makes after login.
import { request } from '../lib/http-client.js';

// The menu: the modules this user can open.
export function getNavigation(headers) {
  return request('GET', '/Api/V8/navigation', { name: 'GET /navigation', headers });
}

// The system settings the app loads at start-up.
export function getConfig(headers) {
  return request('GET', '/Api/V8/meta/config', { name: 'GET /meta/config', headers });
}
