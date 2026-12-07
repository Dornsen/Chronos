import {
  describe, it, before, after, beforeEach,
} from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { Calendar } from '../src/models/Calendar.js';
import { getCalendarForUser, assertCanWriteEvents, hasRole } from '../src/services/access.js';
import {
  startTestServer, clearDb, makeRequest, registerUser,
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

// Owner + one editor + one viewer + one outsider, sharing one extra calendar.
async function setupSharedCalendar() {
  const owner = await registerUser(request);
  const editor = await registerUser(request);
  const viewer = await registerUser(request);
  const outsider = await registerUser(request);

  const calendar = await Calendar.create({
    name: 'Team',
    members: [
      { user: owner.user._id, role: 'owner' },
      { user: editor.user._id, role: 'editor' },
      { user: viewer.user._id, role: 'viewer' },
    ],
  });

  return {
    calendar, owner, editor, viewer, outsider,
  };
}

// Runs fn and returns the thrown error's HTTP status.
async function statusOf(promise) {
  try {
    await promise;
    return 'no error';
  } catch (err) {
    return err.status;
  }
}

describe('hasRole', () => {
  it('ranks owner > editor > viewer', () => {
    assert.equal(hasRole('owner', 'editor'), true);
    assert.equal(hasRole('editor', 'editor'), true);
    assert.equal(hasRole('viewer', 'editor'), false);
    assert.equal(hasRole(null, 'viewer'), false);
  });
});

describe('getCalendarForUser', () => {
  it('returns the calendar and role for every member', async () => {
    const {
      calendar, owner, editor, viewer,
    } = await setupSharedCalendar();
    const id = String(calendar._id);

    assert.equal((await getCalendarForUser(id, owner.user._id)).role, 'owner');
    assert.equal((await getCalendarForUser(id, editor.user._id)).role, 'editor');
    assert.equal((await getCalendarForUser(id, viewer.user._id)).role, 'viewer');
  });

  it('returns 404 for a non-member, same as for a missing calendar', async () => {
    const { calendar, outsider } = await setupSharedCalendar();
    const missingId = String(new mongoose.Types.ObjectId());

    assert.equal(await statusOf(getCalendarForUser(String(calendar._id), outsider.user._id)), 404);
    assert.equal(await statusOf(getCalendarForUser(missingId, outsider.user._id)), 404);
  });

  it('returns 403 when the role is too low', async () => {
    const { calendar, editor, viewer } = await setupSharedCalendar();
    const id = String(calendar._id);

    assert.equal(await statusOf(getCalendarForUser(id, viewer.user._id, 'editor')), 403);
    assert.equal(await statusOf(getCalendarForUser(id, editor.user._id, 'owner')), 403);
  });

  it('returns 400 for an invalid id', async () => {
    const { owner } = await setupSharedCalendar();
    assert.equal(await statusOf(getCalendarForUser('abc', owner.user._id)), 400);
    // 12-character strings pass mongoose.isValidObjectId but are not real ids.
    assert.equal(await statusOf(getCalendarForUser('aaaaaaaaaaaa', owner.user._id)), 400);
  });
});

describe('assertCanWriteEvents', () => {
  it('allows owner and editor, forbids viewer', async () => {
    const { calendar } = await setupSharedCalendar();

    assert.doesNotThrow(() => assertCanWriteEvents(calendar, 'owner'));
    assert.doesNotThrow(() => assertCanWriteEvents(calendar, 'editor'));
    assert.throws(() => assertCanWriteEvents(calendar, 'viewer'), { status: 403 });
  });

  it('forbids everyone, even the owner, in the holidays calendar', async () => {
    const { owner } = await setupSharedCalendar();
    const holidays = await Calendar.findOne({ 'members.user': owner.user._id, isHolidays: true });

    assert.throws(() => assertCanWriteEvents(holidays, 'owner'), { status: 403 });
  });
});
