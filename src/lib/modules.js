// The CRM modules to test, from the list that scripts/fetch-modules.js saved for this instance.

// Each instance has its own file, so one CRM's modules are never used for another.
export function modulesFile(url) {
  return `data/modules.${url.split('/')[2].toLowerCase().replace(':', '_')}.json`;
}

// k6 can only open files while it starts, before it is known whether the journey needs this one.
// So a missing file is not an error until getModules() is called.
const saved = readSavedList();

function readSavedList() {
  try {
    return JSON.parse(open(import.meta.resolve(`../../${modulesFile(__ENV.CRM_HOST.trim())}`)));
  } catch (error) {
    return null;
  }
}

// Returns the names of all saved modules.
export function getAllModules() {
  if (!saved || saved.length === 0) {
    throw new Error(
      `No usable module list in ${modulesFile(__ENV.CRM_HOST.trim())}. Create it with: run.ps1 modules`
    );
  }
  return saved.map((module) => module.moduleName);
}

// Returns the modules to test. CRM_MODULE_NAME limits the test to one of them, as in Locust.
export function getModules() {
  const names = getAllModules();
  const only = (__ENV.CRM_MODULE_NAME || '').split('#')[0].trim();
  if (!only) {
    return names;
  }
  if (!names.includes(only)) {
    throw new Error(`CRM_MODULE_NAME="${only}" is not in ${modulesFile(__ENV.CRM_HOST.trim())}.`);
  }
  return [only];
}
