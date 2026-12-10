import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  addDays, dateKey, DOW_SHORT, formatDayLong, isoWeek, sameDay, startOfMonth, startOfWeek, timeKey,
} from '../../lib/dates';
import { ariaLabel, eventColor, groupByDay } from '../../lib/events';
import { levelWord } from '../../lib/mood';
import EventMark from '../EventMark';
import MoodRing from '../mood/MoodRing';

const MAX_IN_CELL = 3;

// Month grid with ISO week numbers; the focused week is sharp, others blur by distance.
// Click on empty day space creates an event.
// compact (phones): days show marks only, a tap picks the day for the agenda below.
// mood: { entries: Map<dateKey, entry>, noteDates: Set<dateKey>, rings: bool,
//         onOpen(day, rect) } or null.
// rings = false (mood off): only note corners, linking to the day page.
export default function MonthView({
  date, events, calendarsById, now, selectedId, creatingKey,
  onCreate, onSelect, onShowDay, onOpenWeek, compact = false, pickedDay, onPickDay, mood = null,
}) {
  const month = date.getMonth();
  const gridStart = startOfWeek(startOfMonth(date));
  const leadDays = (startOfMonth(date).getDay() + 6) % 7;
  const monthDays = new Date(date.getFullYear(), month + 1, 0).getDate();
  const rowsCount = Math.ceil((leadDays + monthDays) / 7);

  const byDay = useMemo(() => groupByDay(events), [events]);

  const todayRow = Math.floor((startOfWeek(now) - gridStart) / (7 * 86400000));
  const defaultFocus = todayRow >= 0 && todayRow < rowsCount ? todayRow : -1;
  const [hoverRow, setHoverRow] = useState(null);
  const pickedRow = pickedDay
    ? Math.floor((startOfWeek(pickedDay) - gridStart) / (7 * 86400000))
    : -1;
  const focusRow = compact ? pickedRow : hoverRow ?? defaultFocus;

  const rows = [];
  for (let r = 0; r < rowsCount; r += 1) {
    const monday = addDays(gridStart, r * 7);
    const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
    rows.push({ monday, week: isoWeek(monday), days });
  }

  function createAt(day, el) {
    onCreate?.({ day, anchor: el.getBoundingClientRect() });
  }

  return (
    <div className={`month ${compact ? 'month--compact' : ''}`} onMouseLeave={() => setHoverRow(null)}>
      <div className="month__dows" aria-hidden="true">
        <div>{compact ? 'WK' : 'WEEK'}</div>
        {DOW_SHORT.map((d, i) => <div key={d} className={i > 4 ? 'is-weekend' : ''}>{compact ? d[0] : d}</div>)}
      </div>

      <div className="month__rows" style={{ '--rows': rowsCount }}>
        {rows.map((row, r) => {
          const dist = focusRow < 0 ? 1 : Math.abs(r - focusRow);
          const isFocus = focusRow === r;
          return (
            <div
              key={row.week}
              className={`month__row ${isFocus ? 'is-focus' : ''}`}
              style={{ '--dist': dist }}
              onMouseEnter={compact ? undefined : () => setHoverRow(r)}
            >
              <div className="month__wk">
                <button
                  type="button"
                  className="wknum"
                  aria-label={`Week ${row.week}${r === todayRow ? ', this week' : ''}. Open week`}
                  onFocus={() => setHoverRow(r)}
                  onClick={() => onOpenWeek(row.monday)}
                >
                  {row.week}
                </button>
              </div>

              {row.days.map((day, i) => {
                const key = dateKey(day);
                const list = byDay.get(key) || [];
                const cut = list.length > MAX_IN_CELL ? MAX_IN_CELL - 1 : MAX_IN_CELL;
                const shown = list.slice(0, cut);
                const more = list.length - shown.length;
                const isToday = sameDay(day, now);
                const outside = day.getMonth() !== month;
                const entry = mood?.entries.get(key);
                const hasNote = Boolean(mood?.noteDates.has(key));
                const moodText = `${entry ? `, mood ${levelWord(entry.level)}` : ''}${hasNote ? ', has a note' : ''}`;
                if (compact) {
                  const picked = pickedDay && sameDay(day, pickedDay);
                  return (
                    <div key={key} className={`month__cell ${outside ? 'is-outside' : ''}`}>
                      <button
                        type="button"
                        className={`mday ${isToday ? 'is-today' : ''} ${picked ? 'is-picked' : ''}`}
                        aria-pressed={Boolean(picked)}
                        aria-label={`${formatDayLong(day)}${isToday ? ', today' : ''}, ${list.length ? `${list.length} event${list.length > 1 ? 's' : ''}` : 'no events'}${moodText}`}
                        onClick={() => onPickDay(day)}
                      >
                        {hasNote && <span className="mfold" aria-hidden="true" />}
                        <span className="mday__num">{day.getDate()}</span>
                        {entry && <MoodRing level={entry.level} size={12} className="mday__mood" />}
                        <span className="mday__dots" aria-hidden="true">
                          {list.slice(0, 3).map((ev) => (
                            <EventMark key={ev._id} category={ev.category} color={eventColor(ev)} />
                          ))}
                        </span>
                      </button>
                    </div>
                  );
                }
                return (
                  // a click on an empty part of the cell is quick create for the mouse;
                  // from the keyboard the day number button does the same
                  <div
                    key={key}
                    className={`month__cell ${i > 4 ? 'is-weekend' : ''} ${outside ? 'is-outside' : ''} ${creatingKey === key ? 'is-creating' : ''}`}
                    onClick={(e) => {
                      if (e.target === e.currentTarget || e.target.classList.contains('month__events')) createAt(day, e.currentTarget);
                    }}
                  >
                    {onCreate ? (
                      <button
                        type="button"
                        className={`daynum ${isToday ? 'is-today' : ''}`}
                        aria-label={`${formatDayLong(day)}${isToday ? ', today' : ''}, ${list.length ? `${list.length} event${list.length > 1 ? 's' : ''}` : 'no events'}. New event`}
                        onClick={(e) => createAt(day, e.currentTarget.parentElement)}
                      >
                        {day.getDate()}
                      </button>
                    ) : (
                      // read-only: the day number without the "create" action
                      <span className={`daynum ${isToday ? 'is-today' : ''}`}>{day.getDate()}</span>
                    )}

                    {mood && (
                      <MoodCell
                        day={day}
                        now={now}
                        entry={entry}
                        hasNote={hasNote}
                        rings={mood.rings}
                        onOpen={mood.onOpen}
                      />
                    )}

                    <ul className="month__events">
                      {shown.map((ev) => (
                        <li key={ev._id}>
                          <button
                            type="button"
                            className={`mev ${selectedId === ev._id ? 'is-selected' : ''} ${ev.category === 'task' && ev.done ? 'is-done' : ''}`}
                            aria-label={ariaLabel(ev, calendarsById[ev.calendar]?.name)}
                            onClick={(e) => onSelect(ev, e.currentTarget.getBoundingClientRect())}
                          >
                            <EventMark category={ev.category} color={ev.color} />
                            <span className="mev__name">{ev.name}</span>
                            {!ev.allDay && sameDay(ev.startsAt, day) && (
                              <span className="mev__time">{timeKey(ev.startsAt)}</span>
                            )}
                          </button>
                        </li>
                      ))}
                    </ul>
                    {more > 0 && (
                      <button
                        type="button"
                        className="mmore"
                        aria-label={`Show all ${list.length} events on ${formatDayLong(day)}`}
                        onClick={(e) => {
                          onShowDay(day, list, e.currentTarget.getBoundingClientRect());
                        }}
                      >
                        +
                        {more}
                        {' '}
                        more
                      </button>
                    )}
                    {creatingKey === key && <span className="month__new" aria-hidden="true">+ New</span>}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// Mood ring next to the day number + a folded corner if the day has a note.
// Past days and today: the button opens the mood card; future days only get the corner link.
function MoodCell({
  day, now, entry, hasNote, rings, onOpen,
}) {
  const key = dateKey(day);
  const future = !rings || (day > now && !sameDay(day, now));
  const label = formatDayLong(day);
  return (
    <>
      {hasNote && (future ? (
        <Link to={`/day/${key}`} className="mfold mfold--link" aria-label={`Notes for ${label}`} />
      ) : (
        <span className="mfold" aria-hidden="true" />
      ))}
      {!future && (
        <button
          type="button"
          className={`mmood ${entry ? 'is-set' : ''}`}
          aria-label={`Mood for ${label}: ${entry ? levelWord(entry.level) : 'not logged'}${hasNote ? ', has a note' : ''}`}
          onClick={(e) => onOpen(day, e.currentTarget.getBoundingClientRect())}
        >
          <MoodRing level={entry?.level} size={16} />
        </button>
      )}
    </>
  );
}
