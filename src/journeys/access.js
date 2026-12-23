import { endSession, getSession } from '../lib/session.js';

// Logs in once and logs out. Creates nothing.
export async function access() {
  const session = await getSession();
  if (!session) {
    return;
  }
  console.log(`Login OK. Token lifetime: ${session.expiresIn ? `${session.expiresIn}s` : 'not returned'}`);
  endSession();
}
