import { Calendar } from '../models/Calendar.js';
import { Event } from '../models/Event.js';
import { User } from '../models/User.js';
import { inSeries } from '../utils/async.js';
import { reminderEmail } from './emails.js';
import { sendMail } from './mailer.js';

export const CHECK_INTERVAL_MS = 60_000;
const LATE_LIMIT_MS = 5 * 60_000;
const BATCH_SIZE = 100;

async function recipientsOf(event, calendar) {
  const accepted = event.invitees.filter((i) => i.user && i.status === 'accepted');
  const ids = new Set([...calendar.members, ...accepted].map((m) => String(m.user)));
  const users = await User.find({ _id: { $in: [...ids] } }, 'email timezone');
  return [...new Map(users.map((u) => [u.email, u])).values()];
}

async function remindOne(event, now) {
  const { modifiedCount } = await Event.updateOne(
    { _id: event._id, reminderSent: false, remindAt: event.remindAt },
    { $set: { reminderSent: true } },
  );
  if (modifiedCount === 0) return false;

  const calendar = await Calendar.findById(event.calendar);
  if (!calendar) return false;

  const recipients = await recipientsOf(event, calendar);
  await Promise.all(recipients.map((u) => sendMail(reminderEmail({
    to: u.email, event, calendar, now, timeZone: u.timezone,
  }))));
  return true;
}

export async function sendDueReminders(now = new Date()) {
  const due = await Event.find({
    reminderSent: false,
    remindAt: { $lte: now },
    start: { $gte: new Date(now.getTime() - LATE_LIMIT_MS) },
  })
    .sort({ remindAt: 1 })
    .limit(BATCH_SIZE);

  const sent = await inSeries(due, (event) => remindOne(event, now));
  return sent.filter(Boolean).length;
}

let timer = null;
let currentPass = null;

export function startReminderWorker() {
  if (timer) return;
  const tick = () => {
    if (currentPass) return;
    currentPass = sendDueReminders()
      .catch((err) => console.error('Reminder check failed', err))
      .finally(() => { currentPass = null; });
  };
  timer = setInterval(tick, CHECK_INTERVAL_MS);
  timer.unref();
  tick();
}

export async function stopReminderWorker() {
  clearInterval(timer);
  timer = null;
  await currentPass;
}
