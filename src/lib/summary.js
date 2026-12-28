import { API_NAMES } from '../../config/thresholds.js';

// What k6 prints and saves when a test ends: the result, and one line per API with the slowest first.
// `run` is { testId, journey, profile }.
export function summarize({ metrics, state }, run) {
  const apis = listApis(metrics);
  const calls = metrics.http_reqs?.values.count || 0;
  if (calls === 0) {
    return { stdout: '\nThe test did not start: no API was called.\n\n' };
  }
  const unlisted = calls - apis.reduce((total, api) => total + api.calls, 0);
  const problems = [...failedRules(metrics), ...failedChecks(metrics)];
  if (unlisted > 0) {
    problems.push(`${unlisted} calls are missing from the table. Add their names to API_NAMES in config/thresholds.js.`);
  }

  const failed = apis.reduce((total, api) => total + api.failed, 0);
  const facts =
    `Tasks: ${metrics.iterations?.values.count || 0} | API calls: ${calls} | Failed calls: ${failed} | ` +
    `Most users: ${metrics.vus_max?.values.max || 0} | Seconds: ${Math.round(state.testRunDurationMs / 1000)}`;
  const result = { ...run, title: failedRules(metrics).length > 0 ? 'FAILED' : 'PASSED', facts, problems, apis };
  const page = `results/${run.testId}-apis.html`;
  return { stdout: asText(result, page), [page]: asHtml(result) };
}

function listApis(metrics) {
  return API_NAMES.map((name) => {
    const times = metrics[`http_req_duration{name:${name}}`]?.values;
    const outcome = metrics[`http_req_failed{name:${name}}`]?.values;
    // In this metric, `passes` counts the failed calls.
    return { name, times, failed: outcome?.passes || 0, calls: (outcome?.passes || 0) + (outcome?.fails || 0) };
  })
    .filter((api) => api.calls > 0)
    .sort((a, b) => b.times['p(95)'] - a.times['p(95)']);
}

function failedRules(metrics) {
  return Object.entries(metrics).flatMap(([metric, { thresholds = {} }]) =>
    Object.entries(thresholds)
      .filter(([, { ok }]) => !ok)
      .map(([rule]) => `Rule not met: ${metric} ${rule}`)
  );
}

function failedChecks(metrics) {
  const { passes = 0, fails = 0 } = metrics.checks?.values || {};
  return fails > 0 ? [`${fails} of ${passes + fails} checks failed. The reasons are in the messages above.`] : [];
}

const COLUMNS = ['Calls', 'Failed', 'Fastest', 'Average', 'Median', '95% under', 'Slowest'];

function cells({ calls, failed, times }) {
  return [calls, failed, ...['min', 'avg', 'med', 'p(95)', 'max'].map((stat) => asTime(times[stat]))].map(String);
}

function asTime(ms) {
  return ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(2)} s`;
}

function asText({ title, testId, journey, profile, facts, problems, apis }, page) {
  const width = Math.max(3, ...apis.map(({ name }) => name.length));
  const line = (first, rest) => `  ${first.padEnd(width)}${rest.map((cell) => cell.padStart(11)).join('')}`;
  return [
    '',
    `${title} | journey: ${journey} | profile: ${profile} | run ID: ${testId}`,
    facts,
    ...problems.map((problem) => `! ${problem}`),
    '',
    line('API', COLUMNS),
    ...apis.map((api) => line(api.name, cells(api))),
    '',
    `Saved as ${page}`,
    '',
  ].join('\n');
}

function asHtml({ title, testId, journey, profile, facts, problems, apis }) {
  const row = (tag, values) => `<tr>${values.map((value) => `<${tag}>${escape(value)}</${tag}>`).join('')}</tr>`;
  const graphs =
    __ENV.K6_WEB_DASHBOARD_EXPORT === `results/${testId}.html` ? `<p><a href="${testId}.html">Graphs of this test</a> (not saved when the test was very short)</p>` : '';
  return `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<title>API timings ${testId}</title>
<style>
  body { font: 15px/1.5 system-ui, sans-serif; margin: 2rem; color: #1f2328; }
  table { border-collapse: collapse; }
  th, td { padding: 0.4rem 0.9rem; border-bottom: 1px solid #d0d7de; text-align: right; white-space: nowrap; }
  th:first-child, td:first-child { text-align: left; font-family: ui-monospace, Consolas, monospace; }
  tr:hover td { background: #f6f8fa; }
</style>
<h1>${title}: ${escape(journey)}, ${escape(profile)}</h1>
<p>Run ID ${testId}<br>${escape(facts)}</p>
${problems.map((problem) => `<p><strong>${escape(problem)}</strong></p>`).join('')}
<table>
${row('th', ['API', ...COLUMNS])}
${apis.map((api) => row('td', [api.name, ...cells(api)])).join('\n')}
</table>
<p>The API with the slowest calls comes first. "95% under" means that 95% of the calls were faster than this.</p>
${graphs}
</html>
`;
}

function escape(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;');
}
