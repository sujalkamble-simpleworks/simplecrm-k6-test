import { getCalendarWeek } from '../api/calendar.js';
import { expectStatus, expectTrue, jsonBody } from '../lib/checks.js';
import { weekOf } from '../lib/dates.js';
import { logFirst } from '../lib/log.js';
import { getSession } from '../lib/session.js';
import { thinkTime } from '../lib/think-time.js';
import { openFrontPage } from './front-page.js';

// Open this week's calendar. Only reads.
export async function viewCalendar() {
  const session = await getSession();
  if (session) {
    openFrontPage(session);
    openWeek(session);
  }
  thinkTime(5, 11); // Locust waits 4-8 s after this task, plus its general 1-3 s
}

function openWeek(session) {
  const { start, end } = weekOf(new Date());
  const response = getCalendarWeek(session.headers, start, end);
  if (!expectStatus(response, 'calendar', [200])) {
    return;
  }
  const activities = jsonBody(response).data?.calendardata; // calls, meetings and tasks
  if (expectTrue(Array.isArray(activities), 'calendar', 'returned a list of activities')) {
    logFirst(`First calendar opened: ${start} to ${end}, ${activities.length} activities`);
  }
}
