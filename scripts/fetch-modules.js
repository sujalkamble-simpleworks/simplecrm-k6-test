// Reads the CRM's module list and saves it to data/modules.<host>.json.
// Start it with run.ps1 modules or run.sh modules. Ported from Locust's fetch_modules.py.
// It only reads. It keeps every module in which the logged-in user may create records.
import { getEnvironment } from '../config/environments.js';
import { smokeThresholds } from '../config/thresholds.js';
import { getConfig } from '../src/api/app.js';
import { expectStatus, expectTrue, failOnError, jsonBody } from '../src/lib/checks.js';
import { decryptResponse } from '../src/lib/decrypt.js';
import { modulesFile } from '../src/lib/modules.js';
import { endSession, getSession } from '../src/lib/session.js';

// Same list as MODULES_TO_IGNORE in Locust's configs.py.
const IGNORED = ['Emails', 'AOR_Reports', 'scrm_Feedback'];

export const options = {
  vus: 1,
  iterations: 1,
  setupTimeout: '2m',
  thresholds: smokeThresholds,
};

// The work happens in setup() because only its return value reaches handleSummary(),
// which is the only place where k6 can write a file.
export async function setup() {
  const { baseUrl } = getEnvironment();
  console.log(`Target: ${baseUrl}`);

  let modules = null;
  await failOnError(async () => {
    const session = await getSession();
    if (session) {
      modules = await fetchModules(session.headers);
      endSession();
    }
  });
  return { file: modulesFile(baseUrl), modules };
}

export default function () {}

export function handleSummary({ setup_data: result }) {
  if (!result?.modules) {
    return { stdout: '\nNo module list was saved. Any existing file is unchanged.\n' };
  }
  const list = result.modules.map((module) => `  ${module.moduleName.padEnd(28)} ${module.label}`).join('\n');
  return {
    [result.file]: `${JSON.stringify(result.modules, null, 2)}\n`,
    stdout: `\nSaved ${result.modules.length} modules to ${result.file}:\n${list}\n`,
  };
}

// Returns [{ moduleName, label }], or null when the list cannot be read.
async function fetchModules(headers) {
  const response = getConfig(headers);
  if (!expectStatus(response, 'config', [200])) {
    return null;
  }

  const config = await readConfig(jsonBody(response));
  const all = config.moduleData?.modules;
  if (!expectTrue(all && typeof all === 'object', 'config', 'contains a module list')) {
    return null;
  }

  const modules = Object.entries(all)
    // Pseudo-modules such as Home have an empty list here instead of permissions.
    .filter(([name, module]) => Number(module?.access?.create) === 1 && !IGNORED.includes(name))
    .map(([name, module]) => ({ moduleName: name, label: module.label ?? name }))
    .sort((a, b) => (a.moduleName < b.moduleName ? -1 : 1));
  return expectTrue(modules.length > 0, 'config', 'has modules this user may create in') ? modules : null;
}

// Some instances encrypt the config: then `data` is text instead of an object.
async function readConfig(body) {
  const data = body.data ?? body;
  if (typeof data !== 'string') {
    return data;
  }
  const { aesKey } = getEnvironment();
  if (!aesKey) {
    throw new Error('This CRM encrypts its config. Add CRM_AES_KEY to the settings file.');
  }
  let text;
  try {
    text = await decryptResponse(data, aesKey);
  } catch (error) {
    throw new Error('Could not decrypt the CRM config. CRM_AES_KEY is probably wrong for this instance.');
  }
  return JSON.parse(text);
}
