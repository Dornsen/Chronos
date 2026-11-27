import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseDateTime, parseDay, endOfUtcDay } from '../src/utils/dates.js';

describe('parseDateTime', () => {
  it('accepts ISO dates with Z or an offset', () => {
    assert.equal(parseDateTime('2026-12-05T10:00:00+02:00').toISOString(), '2026-12-05T08:00:00.000Z');
    assert.equal(parseDateTime('2026-12-05T08:00Z').toISOString(), '2026-12-05T08:00:00.000Z');
    assert.equal(parseDateTime('2026-12-05T08:00:00.123Z').toISOString(), '2026-12-05T08:00:00.123Z');
  });

  it('rejects dates without a time zone and garbage', () => {
    assert.equal(parseDateTime('2026-12-05T10:00:00'), null); // which zone? unknown
    assert.equal(parseDateTime('2026-12-05'), null);
    assert.equal(parseDateTime('tomorrow'), null);
    assert.equal(parseDateTime(1733389200000), null);
    assert.equal(parseDateTime('2026-13-45T10:00:00Z'), null);
  });
});

describe('parseDay', () => {
  it('returns UTC midnight of the day', () => {
    assert.equal(parseDay('2026-12-05').toISOString(), '2026-12-05T00:00:00.000Z');
  });

  it('rejects impossible dates instead of rolling them over', () => {
    assert.equal(parseDay('2026-02-30'), null);
    assert.equal(parseDay('2026-12-05T00:00:00Z'), null);
    assert.equal(parseDay('05.12.2026'), null);
  });
});

describe('endOfUtcDay', () => {
  it('returns the last millisecond of the UTC day', () => {
    assert.equal(endOfUtcDay(new Date('2026-12-05T13:00:00Z')).toISOString(), '2026-12-05T23:59:59.999Z');
  });
});
