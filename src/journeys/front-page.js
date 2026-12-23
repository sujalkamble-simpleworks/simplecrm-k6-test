import { getConfig, getNavigation } from '../api/app.js';
import { expectStatus } from '../lib/checks.js';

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
