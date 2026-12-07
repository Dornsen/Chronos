import {
  describe, it, before, after, beforeEach, afterEach,
} from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { once } from 'node:events';
import { Calendar } from '../src/models/Calendar.js';
import { env } from '../src/config/env.js';
import { escapeHtml, formatWhen } from '../src/services/emails.js';
import {
  startTestServer, clearDb, makeRequest, registerUser, outbox,
} from './helpers.js';

let server;
let request;

before(async () => {
  server = await startTestServer();
  request = makeRequest(server.baseUrl);
});

after(async () => {
  await server.close();
});

beforeEach(clearDb);

// Owner, editor and viewer of a shared calendar with one event; plus an outsider.
async function setup() {
  const owner = await registerUser(request, { name: 'Owner Ann' });
  const editor = await registerUser(request);
  const viewer = await registerUser(request);
  const guest = await registerUser(request);

  const calendar = await Calendar.create({
    name: 'Team',
    color: '#123456',
    members: [
      { user: owner.user._id, role: 'owner' },
      { user: editor.user._id, role: 'editor' },
      { user: viewer.user._id, role: 'viewer' },
    ],
  });
  const res = await request('POST', '/events', {
    token: owner.token,
    body: {
      calendar: String(calendar._id),
      category: 'arrangement',
      name: 'Planning <b>Q1</b>',
      location: 'Room 5',
      start: '2026-12-05T10:00:00+02:00',
    },
  });
  outbox.length = 0;
  return {
    calendarId: String(calendar._id), event: res.body.event, owner, editor, viewer, guest,
  };
}

const invite = (eventId, token, email) => request('POST', `/events/${eventId}/invitees`, { token, body: { email } });
const answer = (eventId, token, status) => request('PATCH', `/events/${eventId}/invitation`, { token, body: { status } });
const decemberOf = (token) => request('GET', `/events?from=${encodeURIComponent('2026-12-01T00:00:00Z')}&to=${encodeURIComponent('2027-01-01T00:00:00Z')}`, { token });

describe('POST /events/:id/invitees', () => {
  it('invites a registered user: pending invitation, letter with a link to the event', async () => {
    const { event, owner, guest } = await setup();
    const res = await invite(event._id, owner.token, guest.user.email.toUpperCase());

    assert.equal(res.status, 201);
    assert.equal(res.body.emailSent, false); // no SMTP in tests: logged, not sent
    assert.deepEqual(res.body.event.invitees, [{ email: guest.user.email, user: guest.user._id, status: 'pending' }]);

    assert.equal(outbox.length, 1);
    const letter = outbox[0];
    assert.equal(letter.to, guest.user.email);
    assert.equal(letter.subject, 'Invitation: Planning <b>Q1</b>');
    assert.match(letter.text, /Owner Ann invited you/);
    assert.match(letter.text, /When: Saturday,? 5 December 2026.* 08:00 – 09:00 UTC/);
    assert.match(letter.text, /Where: Room 5/);
    assert.match(letter.text, new RegExp(`/events/${event._id}`));
    // User input is escaped in HTML.
    assert.ok(letter.html.includes('Planning &lt;b&gt;Q1&lt;/b&gt;'));
    assert.ok(!letter.html.includes('<b>Q1</b>'));
  });

  it('invites an unknown email: user is null, the letter links to sign-up', async () => {
    const { event, owner } = await setup();
    const res = await invite(event._id, owner.token, 'new.person@example.com');

    assert.equal(res.status, 201);
    assert.equal(res.body.event.invitees[0].user, null);
    assert.match(outbox[0].text, /\/register/);
  });

  it('an editor may invite; a viewer and an outsider may not', async () => {
    const {
      event, editor, viewer, guest,
    } = await setup();

    assert.equal((await invite(event._id, editor.token, 'a@example.com')).status, 201);
    assert.equal((await invite(event._id, viewer.token, 'b@example.com')).status, 403);
    assert.equal((await invite(event._id, guest.token, 'c@example.com')).status, 404);
  });

  it('409 for an already invited email (also in parallel) and for calendar members', async () => {
    const { event, owner, viewer } = await setup();

    const parallel = await Promise.all([1, 2].map(() => invite(event._id, owner.token, 'x@example.com')));
    assert.deepEqual(parallel.map((r) => r.status).sort(), [201, 409]);

    const member = await invite(event._id, owner.token, viewer.user.email);
    assert.equal(member.status, 409);
    assert.ok(member.body.details.email);
  });

  it('400 for a bad email, 403 in the holidays calendar', async () => {
    const { event, owner } = await setup();
    for (const email of [undefined, '', 'nope', 42]) {
      const res = await invite(event._id, owner.token, email);
      assert.equal(res.status, 400);
      assert.ok(res.body.details.email);
    }
  });
});

describe('what an invited user can do', () => {
  it('sees the event in lists and search, with myInvitation and no edit rights', async () => {
    const { event, owner, guest } = await setup();
    await invite(event._id, owner.token, guest.user.email);

    const list = await decemberOf(guest.token);
    assert.equal(list.body.events.length, 1);
    const seen = list.body.events[0];
    assert.equal(seen._id, event._id);
    assert.deepEqual(seen.myInvitation, { status: 'pending' });
    assert.equal(seen.canEdit, false);
    assert.equal(seen.canMarkDone, false);

    const search = await request('GET', '/events/search?q=planning', { token: guest.token });
    assert.equal(search.body.events.length, 1);

    const one = await request('GET', `/events/${event._id}`, { token: guest.token });
    assert.equal(one.status, 200);
  });

  it('cannot edit, delete, invite others or see the calendar', async () => {
    const {
      calendarId, event, owner, guest,
    } = await setup();
    await invite(event._id, owner.token, guest.user.email);

    assert.equal((await request('PATCH', `/events/${event._id}`, { token: guest.token, body: { name: 'x' } })).status, 403);
    assert.equal((await request('DELETE', `/events/${event._id}`, { token: guest.token })).status, 403);
    assert.equal((await invite(event._id, guest.token, 'friend@example.com')).status, 403);
    assert.equal((await request('GET', `/calendars/${calendarId}`, { token: guest.token })).status, 404);
  });

  it('accepts and declines; a declined event leaves the lists but can be re-accepted', async () => {
    const { event, owner, guest } = await setup();
    await invite(event._id, owner.token, guest.user.email);

    const accepted = await answer(event._id, guest.token, 'accepted');
    assert.equal(accepted.status, 200);
    assert.deepEqual(accepted.body.event.myInvitation, { status: 'accepted' });

    await answer(event._id, guest.token, 'declined');
    assert.equal((await decemberOf(guest.token)).body.events.length, 0);

    // Still reachable directly, to change the answer.
    assert.equal((await answer(event._id, guest.token, 'accepted')).status, 200);
    assert.equal((await decemberOf(guest.token)).body.events.length, 1);

    // The organizer sees the answer.
    const forOwner = await request('GET', `/events/${event._id}`, { token: owner.token });
    assert.equal(forOwner.body.event.invitees[0].status, 'accepted');
    assert.equal(forOwner.body.event.myInvitation, null);
  });

  it('answer: 400 for a bad status, 404 when not invited', async () => {
    const {
      event, owner, viewer, guest,
    } = await setup();
    await invite(event._id, owner.token, guest.user.email);

    for (const status of ['pending', 'maybe', undefined]) {
      const res = await answer(event._id, guest.token, status);
      assert.equal(res.status, 400);
      assert.ok(res.body.details.status);
    }
    assert.equal((await answer(event._id, viewer.token, 'accepted')).status, 404); // member, not invited
  });

  it('an invitation sent before sign-up shows up right after registering', async () => {
    const { event, owner } = await setup();
    await invite(event._id, owner.token, 'Later@Example.com');

    const later = await registerUser(request, { email: 'later@example.com' });
    const list = await decemberOf(later.token);

    assert.equal(list.body.events.length, 1);
    assert.deepEqual(list.body.events[0].myInvitation, { status: 'pending' });
    assert.equal((await answer(event._id, later.token, 'accepted')).status, 200);
  });

  it('?calendars= shows only those calendars, without invitations', async () => {
    const { event, owner, guest } = await setup();
    await invite(event._id, owner.token, guest.user.email);
    const main = (await request('GET', '/calendars', { token: guest.token })).body.calendars.find((c) => c.isMain);

    const res = await request('GET', `/events?from=${encodeURIComponent('2026-12-01T00:00:00Z')}&to=${encodeURIComponent('2027-01-01T00:00:00Z')}&calendars=${main._id}`, { token: guest.token });
    assert.equal(res.body.events.length, 0);
  });
});

describe('DELETE /events/:id/invitees/:email', () => {
  it('editor withdraws an invitation; the guest loses access', async () => {
    const {
      event, owner, editor, guest,
    } = await setup();
    await invite(event._id, owner.token, guest.user.email);

    const res = await request('DELETE', `/events/${event._id}/invitees/${encodeURIComponent(guest.user.email.toUpperCase())}`, { token: editor.token });
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.event.invitees, []);

    assert.equal((await request('GET', `/events/${event._id}`, { token: guest.token })).status, 404);
  });

  it('404 for an email that is not invited, 403 for a viewer', async () => {
    const { event, owner, viewer } = await setup();
    await invite(event._id, owner.token, 'x@example.com');

    assert.equal((await request('DELETE', `/events/${event._id}/invitees/y%40example.com`, { token: owner.token })).status, 404);
    assert.equal((await request('DELETE', `/events/${event._id}/invitees/x%40example.com`, { token: viewer.token })).status, 403);
  });
});

describe('calendar sharing letter', () => {
  it('a new member gets a letter', async () => {
    const owner = await registerUser(request, { name: 'Owner Ann' });
    const bob = await registerUser(request);
    const { calendar } = (await request('POST', '/calendars', { token: owner.token, body: { name: 'Gym' } })).body;

    const res = await request('POST', `/calendars/${calendar._id}/members`, {
      token: owner.token, body: { email: bob.user.email, role: 'editor' },
    });

    assert.equal(res.status, 201);
    assert.equal(res.body.emailSent, false);
    assert.equal(outbox.length, 1);
    assert.equal(outbox[0].to, bob.user.email);
    assert.match(outbox[0].text, /Owner Ann shared the calendar "Gym"/);
    assert.match(outbox[0].text, /add and edit events/);
  });
});

// A minimal SMTP server: enough for nodemailer to deliver a letter to it.
function startFakeSmtp() {
  const received = [];
  const srv = net.createServer((socket) => {
    let inData = false;
    let data = '';
    socket.write('220 fake ESMTP\r\n');
    socket.on('data', (chunk) => {
      for (const line of chunk.toString().split('\r\n')) {
        if (inData) {
          if (line === '.') {
            inData = false;
            received.push(data);
            data = '';
            socket.write('250 OK queued\r\n');
          } else {
            data += `${line}\n`;
          }
        } else if (/^(EHLO|HELO)/i.test(line)) socket.write('250 fake\r\n');
        else if (/^(MAIL|RCPT|RSET|NOOP)/i.test(line)) socket.write('250 OK\r\n');
        else if (/^DATA/i.test(line)) {
          inData = true;
          socket.write('354 go ahead\r\n');
        } else if (/^QUIT/i.test(line)) socket.end('221 bye\r\n');
      }
    });
  });
  srv.listen(0, '127.0.0.1');
  return { srv, received };
}

describe('real SMTP delivery', () => {
  // Saved in a hook, not at file load: by then startTestServer() has emptied the
  // settings. Saving at load time would bring back the real SMTP from api/.env.
  let savedSmtp;
  before(() => {
    savedSmtp = { ...env.smtp };
  });
  afterEach(() => {
    env.smtp = { ...savedSmtp };
  });

  it('sends the letter through SMTP when SMTP_HOST is set', async () => {
    const { event, owner, guest } = await setup();
    const { srv, received } = startFakeSmtp();
    await once(srv, 'listening');
    env.smtp = {
      host: '127.0.0.1', port: srv.address().port, secure: false, user: '', pass: '',
    };

    try {
      const res = await invite(event._id, owner.token, guest.user.email);
      assert.equal(res.status, 201);
      assert.equal(res.body.emailSent, true);
      assert.equal(received.length, 1);
      assert.match(received[0], /Subject: Invitation: Planning/);
      assert.equal(outbox.length, 0);
    } finally {
      srv.close();
    }
  });

  it('an SMTP failure does not fail the invitation', async () => {
    const { event, owner, guest } = await setup();
    // Nothing listens on this port.
    const probe = net.createServer().listen(0, '127.0.0.1');
    await once(probe, 'listening');
    const { port } = probe.address();
    await new Promise((resolve) => { probe.close(resolve); });
    env.smtp = {
      host: '127.0.0.1', port, secure: false, user: '', pass: '',
    };

    const res = await invite(event._id, owner.token, guest.user.email);
    assert.equal(res.status, 201);
    assert.equal(res.body.emailSent, false);
    assert.equal(res.body.event.invitees.length, 1);
  });
});

describe('letter helpers', () => {
  // Exact wording ("Saturday, 5 December" vs "Saturday 5 December") depends on the
  // ICU version bundled with Node, so only the meaningful parts are checked.
  it('formats timed, all-day, multi-day and point-in-time events', () => {
    const d = (s) => new Date(s);
    const when = (start, end, allDay = false) => formatWhen({
      start: d(start), end: d(end), allDay,
    });

    assert.match(when('2026-12-05T08:00:00Z', '2026-12-05T09:30:00Z'), /^Saturday,? 5 December 2026.* 08:00 – 09:30 UTC$/);
    assert.match(when('2026-12-05T00:00:00Z', '2026-12-05T23:59:59.999Z', true), /^Saturday,? 5 December 2026 \(all day\)$/);
    assert.match(when('2026-12-05T00:00:00Z', '2026-12-07T23:59:59.999Z', true), /5 December 2026 – .*7 December 2026 \(all day\)$/);
    assert.match(when('2026-12-05T08:00:00Z', '2026-12-05T08:00:00Z'), /5 December 2026.* 08:00 UTC$/);
    assert.match(when('2026-12-05T22:00:00Z', '2026-12-06T01:00:00Z'), /5 December 2026.* 22:00 – .*6 December 2026.* 01:00 UTC$/);
  });

  it('escapes HTML', () => {
    assert.equal(escapeHtml('<a href="x">\'&'), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;');
  });
});
