import { request } from '../lib/http-client.js';

// Needs no login. Contains the public key for encrypting the password.
export function getPublicMeta() {
  return request('GET', '/Api/V8/public/meta', { name: 'GET /public/meta' });
}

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

export function logout(headers) {
  return request('POST', `/Api/V8/auth/logout?timestamp=${Date.now()}`, {
    name: 'POST /auth/logout',
    headers,
  });
}
