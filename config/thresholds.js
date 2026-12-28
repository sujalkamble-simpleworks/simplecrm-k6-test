// Pass/fail rules. There are no response-time limits yet: the times are shown, but never fail a test.
export const smokeThresholds = {
  checks: ['rate==1.00'],
};

// For tests with several users. Both percentages are assumptions. The second rule stops the test early
// when many checks fail, for example because the CRM is in trouble.
export const loadThresholds = checkRules(0.9);

// `allowDropped: false` fails the test when k6 could not start every planned task, because the CRM was too slow.
export function capacityThresholds({ stopBelow = 0.9, allowDropped = true } = {}) {
  return allowDropped ? checkRules(stopBelow) : { ...checkRules(stopBelow), dropped_iterations: ['count==0'] };
}

function checkRules(stopBelow) {
  return {
    checks: ['rate>=0.99', { threshold: `rate>=${stopBelow}`, abortOnFail: true, delayAbortEval: '10s' }],
  };
}

// Every API that a journey calls, with the names from src/api/. src/lib/summary.js lists their times.
export const API_NAMES = [
  'GET /public/meta',
  'POST /auth/login',
  'POST /auth/logout',
  'GET /navigation',
  'GET /meta/config',
  'GET /layout/ListView/:module',
  'GET /layout/ListView/:module?filter',
  'GET /modules/:module/views/search',
  'GET /module/:module/:id',
  'GET /layout/CreateView/:module',
  'POST /module',
  'PATCH /module',
  'GET /layout/ConvertLead/:id',
  'POST /layout/setConvertLead/:id',
  'GET /calendarlayout/calendarview',
  'GET /moreActions?action=export',
  'POST /bulkActions/massExport',
];

// k6 only measures an API separately when it has a rule. These rules always pass.
export const measureEveryApi = Object.fromEntries(
  API_NAMES.flatMap((name) => [
    [`http_req_duration{name:${name}}`, ['p(95)>=0']],
    [`http_req_failed{name:${name}}`, ['rate>=0']],
  ])
);
