import { getConfig, getNavigation } from '../api/app.js';
import { expectStatus } from '../lib/checks.js';

// The session the front page was last opened with. A new login is a new session, so it opens again.
let visitedWith = null;

// The two requests the CRM's front page makes. Runs once per login, as in Locust.
export function openFrontPage(session) {
  if (visitedWith === session) {
    return;
  }
  visitedWith = session;
  expectStatus(getNavigation(session.headers), 'navigation', [200]);
  expectStatus(getConfig(session.headers), 'config', [200]);
}
