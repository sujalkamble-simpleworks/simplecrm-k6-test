import http from 'k6/http';
import { getEnvironment } from '../../config/environments.js';

// The only place that sends requests, so the host rules always apply.
// `name` is the fixed label used in metrics, for example "GET /leads/:id".
// `module` is the CRM module, so results can be split per module.
export function request(method, path, { name, module = null, body = null, headers = {} }) {
  // Full URL = checked base URL + path. A body is sent as JSON.
  const { baseUrl } = getEnvironment();
  return http.request(method, `${baseUrl}${path}`, body === null ? null : JSON.stringify(body), {
    headers: { 'Content-Type': 'application/json', ...headers },
    tags: module ? { name, module } : { name },
    redirects: 0, // a redirect could lead to a host that is not allowed
  });
}
