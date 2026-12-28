// Login and logout requests. `timestamp=` stops a cache from returning an old response.
import { request } from '../lib/http-client.js';

// Needs no login. Contains the public key for encrypting the password.
export function getPublicMeta() {
  return request('GET', '/Api/V8/public/meta', { name: 'GET /public/meta' });
}

// OAuth password login. A 200 response holds access_token, token_type and expires_in.
export function login({ clientId, clientSecret, username, password }) {
  return request('POST', `/Api/V8/auth/login?timestamp=${Date.now()}`, {
    name: 'POST /auth/login',
    body: {
      grant_type: 'password',
      client_id: clientId,
      client_secret: clientSecret,
      username,
      password,
    },
  });
}

// Ends the session that the token in `headers` belongs to.
export function logout(headers) {
  return request('POST', `/Api/V8/auth/logout?timestamp=${Date.now()}`, {
    name: 'POST /auth/logout',
    headers,
  });
}
