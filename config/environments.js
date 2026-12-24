// Target instance and credentials. Every value comes from __ENV (see .env.example).

// CRM_HOST may be any instance under these domains.
export const ALLOWED_DOMAINS = ['simplecrmdev.com', 'simplecrmondemand.com'];

// These hosts are always refused.
export const BLOCKED_HOSTS = ['internalcrmv267baseline.simplecrmondemand.com'];

const REQUIRED_KEYS = [
  'CRM_HOST',
  'CRM_CLIENT_ID',
  'CRM_CLIENT_SECRET',
  'CRM_USERNAME',
  'CRM_PASSWORD',
];

let environment = null;

// Returns the validated settings, or throws before any request can be made.
export function getEnvironment() {
  if (!environment) {
    environment = loadEnvironment();
  }
  return environment;
}

function loadEnvironment() {
  const missing = REQUIRED_KEYS.filter((key) => !__ENV[key]);
  if (missing.length > 0) {
    throw new Error(`Missing settings: ${missing.join(', ')}. Add them to .env.`);
  }

  // The scripts create a new run ID each time. It marks every record the run creates.
  const testId = __ENV.TEST_ID || '';
  if (!/^[a-z0-9-]{1,40}$/i.test(testId)) {
    throw new Error('TEST_ID is missing or invalid. Start the test with scripts/run.ps1 or scripts/run.sh.');
  }

  // Same default as Locust: the password is already encrypted and is sent unchanged.
  const setting = (__ENV.CRM_PASSWORD_ENCRYPTED || 'true').trim().toLowerCase();
  const passwordEncrypted = ['1', 'true', 'yes', 'on'].includes(setting);
  // Encrypted values are hundreds of characters long, so a mix-up is easy to spot.
  if (passwordEncrypted !== __ENV.CRM_PASSWORD.length > 100) {
    throw new Error(
      passwordEncrypted
        ? 'CRM_PASSWORD looks like a normal password. Set CRM_PASSWORD_ENCRYPTED=false.'
        : 'CRM_PASSWORD looks already encrypted. Enter the normal password instead.'
    );
  }

  return {
    testId,
    passwordEncrypted,
    baseUrl: checkHost(__ENV.CRM_HOST.trim()),
    aesKey: __ENV.CRM_AES_KEY || '', // only for instances that encrypt their responses
    credentials: {
      clientId: __ENV.CRM_CLIENT_ID,
      clientSecret: __ENV.CRM_CLIENT_SECRET,
      username: __ENV.CRM_USERNAME,
      password: __ENV.CRM_PASSWORD,
    },
  };
}

function checkHost(url) {
  // https only, with an optional base path. As in Locust, "/Api/V8/..." is added after it:
  //   https://qa-be.example.com          -> https://qa-be.example.com/Api/V8/auth/login
  //   https://baseline-dev.example.com/api -> https://baseline-dev.example.com/api/Api/V8/auth/login
  const match = /^https:\/\/([a-z0-9.-]+)(:\d+)?((?:\/[a-z0-9_-]+)*)\/?$/i.exec(url);
  if (!match) {
    throw new Error('CRM_HOST must look like https://host.example.com or https://host.example.com/api.');
  }

  const host = match[1].toLowerCase();
  if (BLOCKED_HOSTS.includes(host)) {
    throw new Error(`Host "${host}" is in BLOCKED_HOSTS. No request was sent.`);
  }
  if (!ALLOWED_DOMAINS.some((domain) => host.endsWith(`.${domain}`))) {
    throw new Error(
      `Host "${host}" is not under ALLOWED_DOMAINS (config/environments.js). No request was sent.`
    );
  }
  return `https://${host}${match[2] || ''}${match[3]}`;
}
