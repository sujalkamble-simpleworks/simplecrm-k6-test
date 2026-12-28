import { logFirst } from '../lib/log.js';
import { endSession, getSession } from '../lib/session.js';
import { thinkTime } from '../lib/think-time.js';

// Logs in once and logs out. Creates nothing.
export async function access() {
  const session = await getSession();
  if (session) {
    logFirst(`Login OK. Token lifetime: ${session.expiresIn ? `${session.expiresIn}s` : 'not returned'}`);
    endSession();
  }
  thinkTime(1, 3); // without a pause, a longer test would log in non-stop
}
