import { todayInIndia } from '../../utils/dates';
import { markExpiredBatches } from './inventory.repository';

const ONE_HOUR = 60 * 60 * 1000;

/** Marks batches past their expiry date as expired, so Billing can't sell them. */
export async function runExpiryCheck(): Promise<void> {
  try {
    const count = await markExpiredBatches(todayInIndia());
    if (count > 0) console.log(`Expiry check: ${count} batch(es) marked expired`);
  } catch (err) {
    // A failed check must never stop the server; it simply runs again next hour.
    console.error('Expiry check failed:', err);
  }
}

/** Runs the check now, then every hour. Returns a function that stops it. */
export function startExpiryJob(): () => void {
  void runExpiryCheck();
  const timer = setInterval(() => void runExpiryCheck(), ONE_HOUR);
  timer.unref(); // don't keep the process alive just for this timer
  return () => clearInterval(timer);
}