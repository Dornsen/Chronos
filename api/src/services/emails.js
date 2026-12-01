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

const dayFormat = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', dateStyle: 'full' });
const dateTimeFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC', dateStyle: 'full', timeStyle: 'short',
});
const timeFormat = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', timeStyle: 'short' });

/**
 * "Saturday 5 December 2026, 08:00 – 09:00 UTC" / "Saturday 5 December 2026 (all day)".
 * The recipient's time zone is unknown, so timed events are shown in UTC.
 * All-day dates are floating, they are the same everywhere.
 */
export function formatWhen(event) {
  const { start, end, allDay } = event;
  const sameDay = start.toISOString().slice(0, 10) === end.toISOString().slice(0, 10);

  if (allDay) {
    return sameDay
      ? `${dayFormat.format(start)} (all day)`
      : `${dayFormat.format(start)} – ${dayFormat.format(end)} (all day)`;
  }
  if (start.getTime() === end.getTime()) return `${dateTimeFormat.format(start)} UTC`;
  return sameDay
    ? `${dateTimeFormat.format(start)} – ${timeFormat.format(end)} UTC`
    : `${dateTimeFormat.format(start)} – ${dateTimeFormat.format(end)} UTC`;
}

function layout(paragraphs, link) {
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#111">
${paragraphs.map((p) => `<p>${p.html}</p>`).join('\n')}
<p><a href="${escapeHtml(link.url)}" style="display:inline-block;padding:10px 18px;background:#3b82f6;color:#fff;text-decoration:none;border-radius:6px">${escapeHtml(link.label)}</a></p>
<p style="color:#888;font-size:12px">${APP_NAME}</p>
</div>`;
  const text = `${paragraphs.map((p) => p.text).join('\n\n')}\n\n${link.label}: ${link.url}\n\n${APP_NAME}`;
  return { html, text };
}

// Text and HTML versions of one paragraph.
const para = (text, html = escapeHtml(text)) => ({ text, html });

/**
 * Invitation to an event.
 * registered: the email belongs to a user (link to the event) or not (link to sign up).
 */
export function invitationEmail({ to, event, inviter, registered }) {
  const when = formatWhen(event);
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

  return { to, subject: `Invitation: ${event.name}`, ...layout(paragraphs, link) };
}

// Someone was added to a calendar.
export function calendarSharedEmail({ to, calendar, owner, role }) {
  const rights = role === 'editor' ? 'add and edit events' : 'view events';
  const paragraphs = [
    para(
      `${owner.name} shared the calendar "${calendar.name}" with you.`,
      `<b>${escapeHtml(owner.name)}</b> shared the calendar <b>${escapeHtml(calendar.name)}</b> with you.`,
    ),
    para(`You can ${rights} (role: ${role}).`),
  ];
  const link = { label: 'Open the calendar', url: `${env.clientOrigin}/calendar/${calendar._id}` };

  return { to, subject: `${owner.name} shared "${calendar.name}" with you`, ...layout(paragraphs, link) };
}
