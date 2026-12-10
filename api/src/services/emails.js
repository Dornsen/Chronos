import { env } from '../config/env.js';

/*
 * Letter templates: plain text + simple HTML.
 * Everything that came from users (event name, names, descriptions) is escaped
 * before it goes into HTML, otherwise an event called "<script>..." would end up
 * as markup in someone's mailbox.
 */

const APP_NAME = 'Chronos';

export function escapeHtml(text) {
  return String(text ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

const dayFormats = new Map();
// Formatters per time zone: built once, Intl.DateTimeFormat is slow to create.
function formatters(timeZone) {
  if (!dayFormats.has(timeZone)) {
    dayFormats.set(timeZone, {
      day: new Intl.DateTimeFormat('en-GB', { timeZone, dateStyle: 'full' }),
      dateTime: new Intl.DateTimeFormat('en-GB', { timeZone, dateStyle: 'full', timeStyle: 'short' }),
      time: new Intl.DateTimeFormat('en-GB', { timeZone, timeStyle: 'short' }),
      key: new Intl.DateTimeFormat('en-CA', { timeZone, dateStyle: 'short' }),
      zone: new Intl.DateTimeFormat('en-GB', { timeZone, timeZoneName: 'short' }),
    });
  }
  return dayFormats.get(timeZone);
}
const allDayFormat = formatters('UTC').day;

// "GMT+4" for Asia/Tbilisi, "UTC" for UTC.
function zoneLabel(f, date) {
  if (f === formatters('UTC')) return 'UTC';
  return f.zone.formatToParts(date).find((p) => p.type === 'timeZoneName')?.value || 'UTC';
}

/**
 * "Saturday 5 December 2026, 08:00 – 09:00 UTC" / "Saturday 5 December 2026 (all day)".
 * timeZone: the recipient's zone (user.timezone) when known; otherwise timed events
 * are shown in UTC. All-day dates are floating, they are the same everywhere.
 */
export function formatWhen(event, timeZone = 'UTC') {
  const { start, end, allDay } = event;

  if (allDay) {
    const sameDay = start.toISOString().slice(0, 10) === end.toISOString().slice(0, 10);
    return sameDay
      ? `${allDayFormat.format(start)} (all day)`
      : `${allDayFormat.format(start)} – ${allDayFormat.format(end)} (all day)`;
  }
  let f;
  try {
    f = formatters(timeZone || 'UTC');
  } catch {
    f = formatters('UTC');
  }
  const zone = zoneLabel(f, start);
  const sameDay = f.key.format(start) === f.key.format(end);
  if (start.getTime() === end.getTime()) return `${f.dateTime.format(start)} ${zone}`;
  return sameDay
    ? `${f.dateTime.format(start)} – ${f.time.format(end)} ${zone}`
    : `${f.dateTime.format(start)} – ${f.dateTime.format(end)} ${zone}`;
}

/*
 * Letter in the app's "Focus" look: graphite page, pink accent, paper card.
 * Mail clients ignore <style> and modern CSS, so everything is tables + inline styles.
 * Fonts fall back to system ones where web fonts don't load (Gmail, Outlook).
 */
const C = {
  bg: '#1B1A1C',
  fg: '#F1EEF2',
  mute: '#BDB8BE',
  line: '#3A383B',
  accent: '#F4C8EC',
  onAccent: '#1B1A1C',
  paper: '#D9D6D8',
  onPaper: '#1B1A1C',
  paperMute: '#57535A',
};
const MONO = "'JetBrains Mono',ui-monospace,SFMono-Regular,Menlo,Consolas,'Courier New',monospace";
const DISPLAY = "'Archivo Black','Arial Black','Helvetica Neue',Arial,sans-serif";

/**
 * paragraphs: text version (plain) + lead lines in HTML.
 * card: { kicker, title, rows: [{ label, value }], note } — the HTML layout.
 */
function layout(paragraphs, link, card = {}) {
  const {
    kicker = '', title = '', rows = [], lead = paragraphs, note = '',
  } = card;
  const caps = `font-family:${MONO};font-size:11px;letter-spacing:0.12em;text-transform:uppercase;`;
  const rowsHtml = rows.map((r, i) => `<tr><td style="padding:${i ? '14px' : '0'} 0 0;">
<div style="${caps}color:${C.paperMute};">${escapeHtml(r.label)}</div>
<div style="font-family:${MONO};font-size:15px;line-height:1.5;color:${C.onPaper};padding-top:4px;">${escapeHtml(r.value)}</div>
</td></tr>`).join('\n');

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark">
<link href="https://fonts.googleapis.com/css2?family=Archivo+Black&amp;family=JetBrains+Mono:wght@400;600&amp;display=swap" rel="stylesheet">
<title>${escapeHtml(title || APP_NAME)}</title></head>
<body style="margin:0;padding:0;background:${C.bg};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(paragraphs[0]?.text || '')}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.bg};">
<tr><td align="center" style="padding:32px 16px 40px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">

<tr><td style="padding:0 0 36px;font-family:${MONO};font-size:14px;letter-spacing:0.04em;color:${C.fg};">
<span style="display:inline-block;width:10px;height:10px;border:2px solid ${C.accent};border-top-color:transparent;border-radius:50%;vertical-align:-2px;transform:rotate(-30deg);"></span>&nbsp; chronos/
</td></tr>

${kicker ? `<tr><td style="${caps}color:${C.mute};padding:0 0 12px;">${escapeHtml(kicker)}</td></tr>` : ''}

${title ? `<tr><td style="padding:0 0 20px;">
<span style="font-family:${DISPLAY};font-size:34px;line-height:1.25;letter-spacing:-0.02em;color:${C.onAccent};background:${C.accent};padding:0 8px;-webkit-box-decoration-break:clone;box-decoration-break:clone;">${escapeHtml(title)}</span>
</td></tr>` : ''}

${lead.map((p) => `<tr><td style="padding:0 0 12px;font-family:${MONO};font-size:15px;line-height:1.6;color:${C.fg};">${p.html}</td></tr>`).join('\n')}

${rows.length ? `<tr><td style="padding:12px 0 0;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.paper};">
<tr><td style="padding:20px 22px 22px;border-top:3px solid ${C.accent};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
${rowsHtml}
</table>
</td></tr></table>
</td></tr>` : ''}

${note ? `<tr><td style="padding:20px 0 0;font-family:${MONO};font-size:14px;line-height:1.6;color:${C.mute};white-space:pre-line;">${escapeHtml(note)}</td></tr>` : ''}

<tr><td style="padding:28px 0 0;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="background:${C.accent};">
<a href="${escapeHtml(link.url)}" style="display:inline-block;padding:14px 22px;font-family:${MONO};font-size:14px;font-weight:600;letter-spacing:0.04em;color:${C.onAccent};text-decoration:none;">${escapeHtml(link.label)} &rarr;</a>
</td></tr></table>
</td></tr>

<tr><td style="padding:36px 0 0;border-bottom:1px solid ${C.line};"></td></tr>
<tr><td style="padding:16px 0 0;font-family:${MONO};font-size:12px;line-height:1.6;color:${C.mute};">
${APP_NAME} &middot; time, in focus.<br>
If the button doesn't work, open this link:<br>
<a href="${escapeHtml(link.url)}" style="color:${C.accent};word-break:break-all;">${escapeHtml(link.url)}</a>
</td></tr>

</table>
</td></tr></table>
</body></html>`;
  const text = `${paragraphs.map((p) => p.text).join('\n\n')}\n\n${link.label}: ${link.url}\n\n${APP_NAME}`;
  return { html, text };
}

// Text and HTML versions of one paragraph.
const para = (text, html = escapeHtml(text)) => ({ text, html });

/**
 * Invitation to an event.
 * registered: the email belongs to a user (link to the event) or not (link to sign up).
 */
export function invitationEmail({
  to, event, inviter, registered, timeZone,
}) {
  const when = formatWhen(event, timeZone);
  const paragraphs = [
    para(
      `${inviter.name} invited you to "${event.name}".`,
      `<b>${escapeHtml(inviter.name)}</b> invited you to <b>${escapeHtml(event.name)}</b>.`,
    ),
    para(`When: ${when}`),
  ];
  if (event.location) paragraphs.push(para(`Where: ${event.location}`));
  if (event.description) paragraphs.push(para(event.description));

  const link = registered
    ? { label: 'Open the event', url: `${env.clientOrigin}/events/${event._id}` }
    : { label: `Sign up with ${to} to answer`, url: `${env.clientOrigin}/register` };
  if (!registered) {
    paragraphs.push(para(`Create a ${APP_NAME} account with this email address to see the event and answer.`));
  }

  const rows = [{ label: 'When', value: when }];
  if (event.location) rows.push({ label: 'Where', value: event.location });
  const card = {
    kicker: 'Invitation',
    title: event.name,
    lead: [para(`${inviter.name} invited you.`, `<b>${escapeHtml(inviter.name)}</b> invited you.`)],
    rows,
    note: [event.description, registered ? '' : `Create a ${APP_NAME} account with ${to} to see the event and answer.`]
      .filter(Boolean).join('\n\n'),
  };

  return { to, subject: `Invitation: ${event.name}`, ...layout(paragraphs, link, card) };
}

// Someone was added to a calendar.
export function calendarSharedEmail({
  to, calendar, owner, role,
}) {
  const rights = role === 'editor' ? 'add and edit events' : 'view events';
  const paragraphs = [
    para(
      `${owner.name} shared the calendar "${calendar.name}" with you.`,
      `<b>${escapeHtml(owner.name)}</b> shared the calendar <b>${escapeHtml(calendar.name)}</b> with you.`,
    ),
    para(`You can ${rights} (role: ${role}).`),
  ];
  const link = { label: 'Open the calendar', url: `${env.clientOrigin}/calendar/${calendar._id}` };

  const card = {
    kicker: 'Shared calendar',
    title: calendar.name,
    lead: [para('', `<b>${escapeHtml(owner.name)}</b> shared this calendar with you.`)],
    rows: [{ label: 'Your access', value: role === 'editor' ? 'Can edit: add and edit events' : 'Can view: see events' }],
  };

  return { to, subject: `${owner.name} shared "${calendar.name}" with you`, ...layout(paragraphs, link, card) };
}

// "in 30 minutes", "in 2 hours", "in 1 day"; "now" when it is (almost) time.
export function formatTimeLeft(ms) {
  const minutes = Math.round(ms / 60_000);
  if (minutes <= 0) return 'now';
  const plural = (n, unit) => `in ${n} ${unit}${n === 1 ? '' : 's'}`;
  if (minutes < 60) return plural(minutes, 'minute');
  if (minutes < 24 * 60 && minutes % 60 === 0) return plural(minutes / 60, 'hour');
  if (minutes < 24 * 60) return `in ${Math.floor(minutes / 60)} h ${minutes % 60} min`;
  return plural(Math.round(minutes / (24 * 60)), 'day');
}

// Reminder before an event. now: when the letter is sent (for "starts in ...").
export function reminderEmail({
  to, event, calendar, now, timeZone,
}) {
  const left = formatTimeLeft(event.start - now);
  const starts = event.category === 'task' ? 'is due' : 'starts';
  const summary = event.allDay
    ? `"${event.name}" is on ${formatWhen(event, timeZone)}.`
    : `"${event.name}" ${starts} ${left}.`;
  const summaryHtml = event.allDay
    ? `<b>${escapeHtml(event.name)}</b> is on ${escapeHtml(formatWhen(event, timeZone))}.`
    : `<b>${escapeHtml(event.name)}</b> ${starts} ${left}.`;
  const when = formatWhen(event, timeZone);

  const paragraphs = [para(summary, summaryHtml)];
  if (!event.allDay) paragraphs.push(para(`When: ${when}`));
  if (event.location) paragraphs.push(para(`Where: ${event.location}`));
  paragraphs.push(para(`Calendar: ${calendar.name}`));
  if (event.description) paragraphs.push(para(event.description));

  const link = { label: 'Open the event', url: `${env.clientOrigin}/events/${event._id}` };
  const subject = event.allDay
    ? `Reminder: ${event.name}`
    : `Reminder: ${event.name} ${left === 'now' ? 'now' : left}`;

  const rows = [{ label: 'When', value: when }];
  if (event.location) rows.push({ label: 'Where', value: event.location });
  rows.push({ label: 'Calendar', value: calendar.name });
  const card = {
    kicker: event.allDay ? 'Reminder' : `Reminder · ${event.category === 'task' ? 'due' : 'starts'} ${left}`,
    title: event.name,
    lead: [],
    rows,
    note: event.description || '',
  };

  return { to, subject, ...layout(paragraphs, link, card) };
}

// Confirmation of the email address after sign-up.
export function verificationEmail({
  to, name, url, hours,
}) {
  const paragraphs = [
    para(`Hi ${name}!`, `Hi <b>${escapeHtml(name)}</b>!`),
    para(`Confirm your email to finish signing up for ${APP_NAME}. The link works for ${hours} hours.`),
    para("If you didn't sign up, just ignore this letter."),
  ];
  return {
    to,
    subject: `Confirm your email for ${APP_NAME}`,
    ...layout(paragraphs, { label: 'Confirm email', url }, {
      kicker: 'Almost there',
      title: 'Confirm your email',
      lead: [
        para('', `Hi <b>${escapeHtml(name)}</b>! One click and your ${APP_NAME} account is ready.`),
        para('', `The link works for ${hours} hours. If you didn't sign up, just ignore this letter.`),
      ],
    }),
  };
}
