import { detectTeacherAbsences } from '../modules/teacher-absences/teacher-absences.service.js';
import {
  notifyOpenedCampaigns,
  sendPreferenceReminders,
} from '../modules/teaching/teaching.service.js';

// V-01 / V-03 / AE-02: the three time-based MVP rules must also run when the
// API is deployed as a serverless function, where the long-lived interval in
// index.ts never starts. The request middleware schedules this runner at most
// once a minute; every task is idempotent, so overlapping instances are safe.
const RUN_INTERVAL_MS = 60_000;

export type BackgroundResult = {
  openedCampaigns: number;
  preferenceReminders: number;
  teacherAbsences: number;
};

let lastRunAt = 0;
let inFlight: Promise<BackgroundResult> | null = null;

function emptyResult(): BackgroundResult {
  return { openedCampaigns: 0, preferenceReminders: 0, teacherAbsences: 0 };
}

async function execute(): Promise<BackgroundResult> {
  const result = emptyResult();

  try {
    result.openedCampaigns = await notifyOpenedCampaigns();
  } catch (error) {
    console.warn(
      'Campaign opening notification failed:',
      error instanceof Error ? error.message : error,
    );
  }

  try {
    result.preferenceReminders = await sendPreferenceReminders();
  } catch (error) {
    console.warn('Preference reminder failed:', error instanceof Error ? error.message : error);
  }

  try {
    result.teacherAbsences = await detectTeacherAbsences();
  } catch (error) {
    console.warn('Teacher presence sweep failed:', error instanceof Error ? error.message : error);
  }

  return result;
}

export function runDueTasks(force = false): Promise<BackgroundResult> {
  const now = Date.now();
  if (!force && now - lastRunAt < RUN_INTERVAL_MS) {
    return Promise.resolve(emptyResult());
  }
  if (inFlight) {
    return inFlight;
  }

  lastRunAt = now;
  inFlight = execute().finally(() => {
    inFlight = null;
  });
  return inFlight;
}

// Used by the local interval and by the development/test hook: wait for any
// in-flight run first so a forced sweep is deterministic.
export async function forceDueTasks(): Promise<BackgroundResult> {
  if (inFlight) {
    await inFlight;
  }
  return runDueTasks(true);
}
