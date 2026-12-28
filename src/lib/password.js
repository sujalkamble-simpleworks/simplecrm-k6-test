import encoding from 'k6/encoding';

// The algorithm the CRM's login page uses.
const RSA_OAEP = { name: 'RSA-OAEP', hash: 'SHA-256' };

// Encrypts the password the way the CRM's login page does. `publicKey` is the PEM text from public/meta.
export async function encryptPassword(publicKey, password) {
  // PEM text to key: drop the BEGIN/END lines and line breaks, decode the base64, import the key.
  const keyBytes = encoding.b64decode(publicKey.replace(/-----[A-Z ]+-----|\s+/g, ''));
  const key = await crypto.subtle.importKey('spki', keyBytes, RSA_OAEP, false, ['encrypt']);
  // Encrypt, and return the result as base64, the form the login request expects.
  const passwordBytes = encoding.b64decode(encoding.b64encode(password)); // text to UTF-8 bytes
  return encoding.b64encode(await crypto.subtle.encrypt(RSA_OAEP, key, passwordBytes));
}
