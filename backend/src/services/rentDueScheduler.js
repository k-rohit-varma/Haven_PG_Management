import { generateRentDues } from './rentPaymentService.js';
import { logger } from '../utils/logger.js';

const TWELVE_HOURS_MS = 12 * 60 * 60 * 1000;

export function startRentDueScheduler() {
  let running = false;

  const run = async () => {
    if (running) {
      logger.warn({ event: 'scheduled_rent_due_reconciliation_skipped', reason: 'previous_run_still_active' });
      return;
    }

    running = true;
    const startedAt = Date.now();
    try {
      const result = await generateRentDues();
      logger.info({ event: 'scheduled_rent_due_reconciliation_completed', ...result, durationMs: Date.now() - startedAt });
    } catch (error) {
      logger.error({ event: 'scheduled_rent_due_reconciliation_failed', errorName: error.name, errorMessage: error.message, durationMs: Date.now() - startedAt });
    } finally {
      running = false;
    }
  };

  void run();
  const timer = setInterval(run, TWELVE_HOURS_MS);
  timer.unref();

  return () => clearInterval(timer);
}
