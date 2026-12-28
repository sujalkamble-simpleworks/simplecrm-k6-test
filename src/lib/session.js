import { sha256 } from 'k6/crypto';
import exec from 'k6/execution';
import { getEnvironment } from '../../config/environments.js';
import { getPublicMeta, login, logout } from '../api/auth.js';
import { errorMessage, expectStatus, expectTrue, jsonBody } from './checks.js';
import { encryptPassword } from './password.js';

// k6 gives each VU its own copy of this module, so each VU has its own session.
let session = null;

// Returns { headers, expiresIn }, logging in only when needed, or null if login failed.
export async function getSession() {
  if (!session || (session.refreshAt && Date.now() >= session.refreshAt)) {
    session = await openSession();
  }
  return session;
}

// Logs out and forgets the token, so the next getSession() logs in again.
export function endSession() {
  if (!session) {
    return;
  }
  const response = logout(session.headers);
  session = null;
  expectStatus(response, 'logout', [200, 204]);
}

// Logs in and builds the headers that every later request sends. Returns null on failure.
async function openSession() {
  const response = await sendLogin();
  if (!response || !expectStatus(response, 'login', [200])) {
    return null;
  }
  const data = jsonBody(response);
  if (!expectTrue(data.access_token, 'login', 'returned an access token')) {
    return null;
  }

  // The CRM returned about 8 hours on 2026-12-23. Without expires_in the token is never refreshed.
  const expiresIn = Number(data.expires_in) || null;
  return {
    headers: {
      Authorization: `${data.token_type || 'Bearer'} ${data.access_token}`,
      Accept: 'application/vnd.api+json',
    },
    expiresIn,
    refreshAt: expiresIn ? Date.now() + expiresIn * 1000 * 0.9 : null, // refresh 10% early
  };
}

// Returns the login response, or null when the CRM gave no key to encrypt the password with.
async function sendLogin() {
  // A pre-encrypted password is sent as it is.
  const { credentials, passwordEncrypted } = getEnvironment();
  if (passwordEncrypted) {
    return login(credentials);
  }

  // A normal password is encrypted with the CRM's current public key. At most two tries.
  let response = null;
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const publicKey = fetchPublicKey();
    if (!publicKey) {
      return null;
    }
    const password = await encryptPassword(publicKey, credentials.password);
    response = login({ ...credentials, password });

    // Try again only when the key was wrong. Repeating a wrong password could lock the account.
    if (response.status !== 400 || !/decrypt/i.test(errorMessage(response))) {
      return response;
    }
    console.warn(`The CRM could not decrypt the password made with its key ${fingerprint(publicKey)}.`);
  }
  return response;
}

// Gets the public key from /public/meta. Returns null when the CRM offers none.
// Only the first VU logs the key's fingerprint, to keep the output short.
function fetchPublicKey() {
  const response = getPublicMeta();
  if (!expectStatus(response, 'public key', [200])) {
    return null;
  }
  const publicKey = jsonBody(response).otherData?.encryptionKey;
  if (!expectTrue(publicKey, 'public key', 'was offered by the CRM')) {
    return null;
  }
  if (exec.vu.idInTest === 1) {
    console.log(`Password key: ${fingerprint(publicKey)}`);
  }
  return publicKey;
}

// A short ID for the key. A different value means the key changed or differs between servers.
function fingerprint(publicKey) {
  return sha256(publicKey, 'hex').slice(0, 12);
}
