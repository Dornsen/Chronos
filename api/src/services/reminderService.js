import { Calendar } from '../models/Calendar.js';
import { Event } from '../models/Event.js';
import { User } from '../models/User.js';
import { inSeries } from '../utils/async.js';
import { reminderEmail } from './emails.js';
import { sendMail } from './mailer.js';

/*
 * Email reminders.
 *
 * An event with reminderMinutes has remindAt = start - reminderMinutes (see the Event model).
 * Once a minute the worker takes events whose remindAt has come and sends a letter to
 * - every member of the event's calendar (the creator is one of them),
 * - every invited user who accepted.
 *
 * reminderSent makes sure a reminder goes out once; moving the event or changing
 * reminderMinutes schedules it again (the model hook resets the flag).
 *
 * If the server was down, a late reminder is still sent while the event has not
 * started yet (LATE_LIMIT); reminders of events that already started are dropped.
 */

export const CHECK_INTERVAL_MS = 60_000;
// The check runs once a minute, so a reminder "at start" can be up to a minute late.
const LATE_LIMIT_MS = 5 * 60_000;
// Per check. The rest waits for the next minute.
const BATCH_SIZE = 100;

// Users that get the reminder of this event, one per email: { email, timezone }.
async function recipientsOf(event, calendar) {
  const accepted = event.invitees.filter((i) => i.user && i.status === 'accepted');
  const ids = new Set([...calendar.members, ...accepted].map((m) => String(m.user)));
  const users = await User.find({ _id: { $in: [...ids] } }, 'email timezone');
  return [...new Map(users.map((u) => [u.email, u])).values()];
}

/**
 * Sends the reminder of one event. Returns true if this call sent it.
 */
async function remindOne(event, now) {
  // Claim the reminder first: if two API instances (or two overlapping passes)
  // see the same event, only the one that flips the flag sends the letters.
  // remindAt in the filter: an event moved a moment ago is left for its new time.
  const { modifiedCount } = await Event.updateOne(
    { _id: event._id, reminderSent: false, remindAt: event.remindAt },
    { $set: { reminderSent: true } },
  );
  if (modifiedCount === 0) return false;

  const calendar = await Calendar.findById(event.calendar);
  if (!calendar) return false; // deleted meanwhile

  const recipients = await recipientsOf(event, calendar);
  // Time in each recipient's own zone (UTC if the browser never sent one).
  await Promise.all(recipients.map((u) => sendMail(reminderEmail({
    to: u.email, event, calendar, now, timeZone: u.timezone,
  }))));
  return true;
}

/**
 * One pass of the worker: sends every reminder that is due at `now`.
 * Returns how many events were reminded about (tests use it).
 */
export async function sendDueReminders(now = new Date()) {
  const due = await Event.find({
    reminderSent: false,
    remindAt: { $lte: now },
    start: { $gte: new Date(now.getTime() - LATE_LIMIT_MS) },
  })
    .sort({ remindAt: 1 })
    .limit(BATCH_SIZE);

  // One event at a time: the letters go through one SMTP account.
  const sent = await inSeries(due, (event) => remindOne(event, now));
  return sent.filter(Boolean).length;
}

let timer = null;
let currentPass = null; // the pass that is running now, if any

// Runs sendDueReminders every minute. Never throws: a failed pass is logged and retried.
export function startReminderWorker() {
  if (timer) return;
  const tick = () => {
    if (currentPass) return; // the previous pass is still sending
    currentPass = sendDueReminders()
      .catch((err) => console.error('Reminder check failed', err))
      .finally(() => { currentPass = null; });
  };
  timer = setInterval(tick, CHECK_INTERVAL_MS);
  timer.unref(); // does not keep the process alive on shutdown
  tick();
}

// Stops the timer and waits for a pass that is sending right now (used on shutdown).
export async function stopReminderWorker() {
  clearInterval(timer);
  timer = null;
  await currentPass;
}
