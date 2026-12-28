// Pass/fail rules. Response-time targets are added once they have been agreed.
// Smoke: every check in the run must pass, or k6 marks the run as failed.
export const smokeThresholds = {
  checks: ['rate==1.00'],
};
