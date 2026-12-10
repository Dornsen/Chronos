// API events → view models and layout.
import {
  addDays, dateKey, parseDateKey, startOfDay, timeKey, formatDayTiny, MINUTES_IN_DAY,
} from './dates';

export const CATEGORIES = ['arrangement', 'reminder', 'task'];
export const CATEGORY_LABEL = { arrangement: 'Arrangement', reminder: 'Reminder', task: 'Task' };

// API event → local Dates. All-day dates are floating (read from YYYY-MM-DD).
// endsAt is exclusive; reminders / tasks have endsAt === startsAt.
export function normalizeEvent(e) {
  if (e.allDay) {
    const first = parseDateKey(e.start.slice(0, 10));
    const last = parseDateKey((e.end || e.start).slice(0, 10)) || first;
    return {
      ...e, startsAt: first, endsAt: addDays(last, 1), lastDay: last,
    };
  }
  const startsAt = new Date(e.start);
  const endsAt = e.end ? new Date(e.end) : startsAt;
  const lastDay = startOfDay(endsAt > startsAt ? new Date(endsAt.getTime() - 1) : startsAt);
  return {
    ...e, startsAt, endsAt, lastDay,
  };
}

export function isMultiDay(ev) {
  return ev.lastDay.getTime() !== startOfDay(ev.startsAt).getTime();
}

// all-day or multi-day → all-day row
export function isAllDayRow(ev) {
  return ev.allDay || isMultiDay(ev);
}

// Map "YYYY-MM-DD" -> events touching that day, sorted for display.
export function groupByDay(events) {
  const map = new Map();
  for (const ev of events) {
    for (let d = startOfDay(ev.startsAt); d <= ev.lastDay; d = addDays(d, 1)) {
      const key = dateKey(d);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(ev);
    }
  }
  for (const list of map.values()) list.sort(compareForDay);
  return map;
}

function compareForDay(a, b) {
  const rowA = isAllDayRow(a) ? 0 : 1;
  const rowB = isAllDayRow(b) ? 0 : 1;
  if (rowA !== rowB) return rowA - rowB;
  if (a.startsAt - b.startsAt) return a.startsAt - b.startsAt;
  return (b.endsAt - b.startsAt) - (a.endsAt - a.startsAt);
}

export function timeLabel(ev) {
  if (ev.allDay) return 'all day';
  const start = timeKey(ev.startsAt);
  if (ev.category === 'task') return `due ${start}`;
  if (ev.category === 'reminder' || ev.endsAt <= ev.startsAt) return start;
  if (isMultiDay(ev)) return `${start} → ${formatDayTiny(ev.lastDay)} ${timeKey(ev.endsAt)}`;
  return `${start}–${timeKey(ev.endsAt)}`;
}

export function whenLabel(ev) {
  const day = formatDayTiny(ev.startsAt);
  if (ev.allDay && isMultiDay(ev)) return `${day} – ${formatDayTiny(ev.lastDay)} · all day`;
  return `${day} · ${timeLabel(ev)}`;
}

export function ariaLabel(ev, calendarName) {
  const type = ev.category === 'arrangement' ? 'event' : ev.category;
  const done = ev.category === 'task' && ev.done ? ', done' : '';
  return `${type}: ${ev.name}, ${whenLabel(ev)}${calendarName ? `, ${calendarName} calendar` : ''}${done}`;
}

/*
 * Week view overlap layout for one day.
 * items: [{ ev, top, bottom }] in minutes. Adds { col, cols, span }:
 * left = col / cols, width = span / cols.
 */
export function layoutDay(items) {
  const sorted = [...items].sort((a, b) => a.top - b.top || b.bottom - a.bottom);
  const result = [];
  let cluster = [];
  let columns = []; // bottom of the last item in each column
  let clusterEnd = -1;

  const flush = () => {
    const cols = columns.length;
    for (const it of cluster) {
      let span = 1;
      for (let c = it.col + 1; c < cols; c += 1) {
        const blocked = cluster.some((o) => o.col === c && o.top < it.bottom && it.top < o.bottom);
        if (blocked) break;
        span += 1;
      }
      result.push({ ...it, cols, span });
    }
    cluster = [];
    columns = [];
  };

  for (const it of sorted) {
    if (cluster.length && it.top >= clusterEnd) flush();
    let col = columns.findIndex((bottom) => bottom <= it.top);
    if (col === -1) {
      col = columns.length;
      columns.push(it.bottom);
    } else {
      columns[col] = it.bottom;
    }
    cluster.push({ ...it, col });
    clusterEnd = Math.max(cluster.length === 1 ? it.bottom : clusterEnd, it.bottom);
  }
  if (cluster.length) flush();
  return result;
}

// Timed single-day segments for layoutDay. minMinutes = min block height.
export function dayItems(events, day, minMinutes) {
  const dayStart = startOfDay(day);
  const dayEnd = addDays(dayStart, 1);
  return events
    .filter((ev) => !isAllDayRow(ev)
      && ev.startsAt < dayEnd
      && (ev.endsAt > dayStart || ev.startsAt >= dayStart))
    .map((ev) => {
      const top = Math.max(0, (ev.startsAt - dayStart) / 60000);
      const realBottom = Math.min(MINUTES_IN_DAY, (ev.endsAt - dayStart) / 60000);
      const bottom = Math.min(MINUTES_IN_DAY, Math.max(realBottom, top + minMinutes));
      return {
        ev, top: Math.min(top, MINUTES_IN_DAY - minMinutes), bottom, realBottom,
      };
    });
}

// All-day row: overlapping bars get separate lanes.
// Returns [{ ev, startCol, endCol, lane }], columns 0..6.
export function layoutAllDay(events, weekStart) {
  const weekEnd = addDays(weekStart, 6);
  const bars = events
    .filter((ev) => isAllDayRow(ev)
      && startOfDay(ev.startsAt) <= weekEnd
      && ev.lastDay >= weekStart)
    .map((ev) => {
      const s = startOfDay(ev.startsAt) < weekStart ? weekStart : startOfDay(ev.startsAt);
      const e = ev.lastDay > weekEnd ? weekEnd : ev.lastDay;
      return {
        ev,
        startCol: Math.round((s - weekStart) / 86400000),
        endCol: Math.round((e - weekStart) / 86400000),
      };
    })
    .sort((a, b) => a.startCol - b.startCol || (b.endCol - b.startCol) - (a.endCol - a.startCol));

  const laneEnds = [];
  for (const bar of bars) {
    let lane = laneEnds.findIndex((end) => end < bar.startCol);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(bar.endCol);
    } else {
      laneEnds[lane] = bar.endCol;
    }
    bar.lane = lane;
  }
  return bars;
}

// ---------- color ----------

function luminance(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return 0;
  const n = parseInt(m[1], 16);
  const channel = (v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  // RGB from a hex number (bit shifts are the most direct way to write it)
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

// Black or white text, by WCAG contrast.
export function textOn(hex) {
  const l = luminance(hex);
  const onDark = (1.05) / (l + 0.05);
  const onLight = (l + 0.05) / (luminance('#1B1A1C') + 0.05);
  return onLight >= onDark ? '#1B1A1C' : '#FFFFFF';
}

export function eventColor(ev) {
  return /^#[0-9a-f]{6}$/i.test(ev.color || '') ? ev.color : '#F4C8EC';
}
