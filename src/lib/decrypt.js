import encoding from 'k6/encoding';

// Decrypts a response that the CRM encrypted with CRM_AES_KEY. Ported from Locust's utils/crypto.py.
// Format: base64 of { amtext: cipher text, slam_ltol: salt in hex, iavmol: IV in hex }
// The secret is used as plain text. It is not decoded from hex, even though it looks like hex.
export async function decryptResponse(envelope, secret) {
  const { amtext, slam_ltol: salt, iavmol: iv } = JSON.parse(encoding.b64decode(envelope, 'std', 's'));

  const secretBytes = encoding.b64decode(encoding.b64encode(secret));
  const secretKey = await crypto.subtle.importKey('raw', secretBytes, 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-512', iterations: 999, salt: hexToBytes(salt) },
    secretKey,
    { name: 'AES-CBC', length: 256 },
    false,
    ['decrypt']
  );

  const plain = await crypto.subtle.decrypt(
    { name: 'AES-CBC', iv: hexToBytes(iv) },
    key,
    encoding.b64decode(amtext)
  );
  return encoding.b64decode(encoding.b64encode(plain), 'std', 's'); // bytes to text
}

function hexToBytes(hex) {
  return new Uint8Array(hex.match(/../g).map((pair) => parseInt(pair, 16)));
}
