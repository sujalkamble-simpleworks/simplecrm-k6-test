// Profiles that measure what an instance can handle. They start a fixed number of tasks per minute, even
// when the CRM gets slow. With a fixed number of users, a slow CRM would get less work and look better.
//
// How the load is calculated:
//   tasks per minute at peak = PEAK_USERS * 60 / SECONDS_PER_TASK
//   for example 50 users who only read records: 50 * 60 / 4 = 750
import { capacityThresholds } from '../thresholds.js';

// ASSUMPTION: 50 people work in the CRM at the same moment in the busiest hour. Set the real number in
// the instance's settings file.
const PEAK_USERS = Number(__ENV.PEAK_USERS || 50);
if (!Number.isInteger(PEAK_USERS) || PEAK_USERS < 1) {
  throw new Error(`PEAK_USERS="${__ENV.PEAK_USERS}" must be a whole number, for example 50.`);
}

// How long one user needs for a task: the average pause of the journey, plus the time the CRM needs to answer.
// ASSUMPTION: the CRM needs 2 seconds. It needs more to save records, measured with one user on 2026-12-24.
export const SECONDS_PER_TASK = {
  calendar: 4,
  'convert-lead': 12,
  'create-record': 9,
  'filtered-search': 4,
  'list-records': 4,
  'mass-export': 4,
  mixed: 4, // pauses of 2 seconds on average, calculated from its weights
  'read-record': 4,
  'search-panel': 4,
  'update-record': 5,
};
const secondsPerTask = SECONDS_PER_TASK[__ENV.JOURNEY] || 10; // src/main.js refuses any other journey

// Records that a task leaves in the CRM. `update-record` creates one per module for each user instead.
// Out of 21 `mixed` tasks, one saves 1 record and one saves 4. Its updates add a few more.
const RECORDS_PER_TASK = { 'convert-lead': 4, 'create-record': 1, mixed: 0.3 };

// Every stage is [minutes, share of the peak]. The load moves evenly to that share during the stage.
// ASSUMPTION: all shares and durations are common starting points, not measured values.
export const capacityProfiles = {
  // A normal day.
  baseline: build(0.5, [[10, 0.5]], capacityThresholds({ allowDropped: false })),

  // The busiest hour.
  load: build(0, [[5, 1], [20, 1], [2, 0]], capacityThresholds({ allowDropped: false })),

  // Equal steps, long enough for new servers to start: does twice the load work with twice the servers?
  scalability: build(
    0,
    [[1, 0.5], [9, 0.5], [1, 1], [9, 1], [1, 1.5], [9, 1.5], [1, 2], [9, 2]],
    capacityThresholds()
  ),

  // More and more load until the CRM breaks. The test then stops by itself.
  stress: build(0, [[2, 1], [3, 1], [2, 2], [3, 2], [2, 3], [3, 3], [2, 4], [3, 4]], capacityThresholds()),

  // A sudden rush. It only stops when half of the checks fail, so that the recovery is measured too.
  spike: build(
    0.3,
    [[3, 0.3], [0.25, 3], [5, 3], [0.25, 0.3], [5, 0.3]],
    capacityThresholds({ stopBelow: 0.5 })
  ),

  // Many hours of steady work, to find problems that grow slowly.
  soak: build(0.7, [[240, 0.7]], capacityThresholds({ allowDropped: false })),

  // Busy, then quiet: do users notice when servers are removed?
  'scale-in': build(0, [[2, 1], [10, 1], [1, 0.1], [20, 0.1]], capacityThresholds({ allowDropped: false })),
};

function build(start, stages, thresholds) {
  const tasksPerMinute = (share) => Math.round((PEAK_USERS * share * 60) / secondsPerTask);
  const busiest = Math.ceil(PEAK_USERS * Math.max(...stages.map(([, share]) => share)));
  return {
    scenarios: {
      capacity: {
        executor: 'ramping-arrival-rate',
        timeUnit: '1m',
        startRate: tasksPerMinute(start),
        stages: stages.map(([minutes, share]) => ({
          duration: `${minutes * 60}s`,
          target: tasksPerMinute(share),
        })),
        // A slow CRM keeps users busy for longer, so more of them are needed to start the same number of tasks.
        preAllocatedVUs: Math.ceil(busiest * 1.5),
        maxVUs: busiest * 3,
      },
    },
    thresholds,
  };
}

// One line about what a profile is going to do, so that nobody is surprised.
export function describeLoad(name) {
  const { startRate, stages } = capacityProfiles[name].scenarios.capacity;
  let minutes = 0;
  let tasks = 0;
  let rate = startRate;
  for (const { duration, target } of stages) {
    const length = parseFloat(duration) / 60;
    minutes += length;
    tasks += ((rate + target) / 2) * length;
    rate = target;
  }
  const highest = Math.max(startRate, ...stages.map(({ target }) => target));
  const records = Math.round(tasks * (RECORDS_PER_TASK[__ENV.JOURNEY] || 0));
  return (
    `Load: up to ${highest} tasks per minute, like ${Math.round((highest * secondsPerTask) / 60)} users. ` +
    `About ${Math.round(tasks)} tasks in ${Math.round(minutes)} minutes` +
    (records > 0 ? `, which save about ${records} records.` : '.')
  );
}
