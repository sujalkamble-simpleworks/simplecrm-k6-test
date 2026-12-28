import { check } from 'k6';
import { getEnvironment } from '../../config/environments.js';

// Records a check for the step and logs the CRM's reason when it fails.
export function expectStatus(response, step, statuses) {
  const ok = check(response, {
    [`${step}: status is ${statuses.join(' or ')}`]: (r) => statuses.includes(r.status),
  });
  if (!ok) {
    console.error(`${step} failed: HTTP ${response.status}. ${describeError(response)}`);
  }
  return ok;
}

// Records a check for any other condition and logs it when it fails.
export function expectTrue(condition, step, expectation) {
  const ok = check(null, { [`${step}: ${expectation}`]: () => Boolean(condition) });
  if (!ok) {
    console.error(`${step} failed: expected "${expectation}"`);
  }
  return ok;
}

// k6 reports success even when the script itself crashes, so record a crash as a failed check.
export async function failOnError(run) {
  try {
    await run();
  } catch (error) {
    check(null, { 'script: ran without errors': () => false });
    throw error;
  }
}

// The parsed JSON body, or {} when the body is empty or not JSON.
export function jsonBody(response) {
  try {
    return response.json() || {};
  } catch (error) {
    return {};
  }
}

// The CRM's own error message, or '' when there is none. Mask credentials before logging it.
export function errorMessage(response) {
  // Covers OAuth errors (error, error_description), plain messages, and JSON:API errors[].
  const data = jsonBody(response);
  const details = [].concat(data.errors || [])[0] || {};
  return [data.error, data.error_description, data.message, details.title, details.detail]
    .filter((part) => typeof part === 'string' && part)
    .join(' - ');
}

// Reports only the CRM's error message, never the whole body, with credentials masked.
function describeError(response) {
  let text = errorMessage(response);
  if (!text) {
    const fields = Object.keys(jsonBody(response)).join(', ');
    return response.error || `No error message. Response fields: ${fields || 'none'}`;
  }
  // Replace any credential that appears in the message with ***, then keep at most 300 characters.
  for (const secret of Object.values(getEnvironment().credentials)) {
    text = text.split(secret).join('***');
  }
  return text.slice(0, 300);
}
