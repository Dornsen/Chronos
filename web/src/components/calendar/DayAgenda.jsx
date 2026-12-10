import { useMemo } from 'react';
import {
  addDays, dateKey, DOW_LONG, DOW_SHORT, MONTHS, sameDay, startOfWeek, timeKey,
} from '../../lib/dates';
import { ariaLabel, eventColor, groupByDay } from '../../lib/events';
import EventMark from '../EventMark';

// "MON 16 NOV · TODAY"
export function dayHeading(day, now, withMonth = true) {
  const dow = DOW_SHORT[(day.getDay() + 6) % 7];
  const month = withMonth ? ` ${MONTHS[day.getMonth()].slice(0, 3).toUpperCase()}` : '';
  return `${dow} ${day.getDate()}${month}${sameDay(day, now) ? ' · TODAY' : ''}`;
}

function timeLines(ev, day) {
  if (ev.allDay) return ['All', 'day'];
  if (ev.category === 'task') return ['Due', timeKey(ev.startsAt)];
  if (ev.category === 'reminder' || ev.endsAt <= ev.startsAt) return [timeKey(ev.startsAt), ''];
  const starts = sameDay(ev.startsAt, day);
  const ends = sameDay(ev.lastDay, day);
  if (starts && ends) return [timeKey(ev.startsAt), timeKey(ev.endsAt)];
  if (starts) return [timeKey(ev.startsAt), '→'];
  if (ends) return ['→', timeKey(ev.endsAt)];
  return ['All', 'day'];
}

export function AgendaList({
  day, events, calendarsById, selectedId, onSelect,
}) {
  if (!events.length) return <p className="agenda__empty">Nothing planned</p>;
  return (
    <ul className="agenda__list">
      {events.map((ev) => {
        const [a, b] = timeLines(ev, day);
        const color = eventColor(ev);
        const calName = calendarsById[ev.calendar]?.name;
        return (
          <li key={ev._id}>
            <button
              type="button"
              className={`agenda__item ${selectedId === ev._id ? 'is-selected' : ''} ${ev.category === 'task' && ev.done ? 'is-done' : ''}`}
              style={{ '--ev': color }}
              aria-label={ariaLabel(ev, calName)}
              onClick={(e) => onSelect(ev, e.currentTarget.getBoundingClientRect())}
            >
              <span className="agenda__time" aria-hidden="true">
                <span>{a}</span>
                {b && <span className="agenda__end">{b}</span>}
              </span>
              <span className="agenda__what" aria-hidden="true">
                <span className="agenda__name">
                  <EventMark category={ev.category} color={color} />
                  <span>{ev.name}</span>
                </span>
                {calName && <span className="agenda__cal">{calName}</span>}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

// Mobile week: day strip + one list per day.
export function WeekAgenda({
  date, events, calendarsById, now, selectedId, onSelect, onCreate,
}) {
  const weekStart = startOfWeek(date);
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const byDay = useMemo(() => groupByDay(events), [events]);

  function jump(day) {
    const el = document.getElementById(`agenda-${dateKey(day)}`);
    if (!el) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    el.focus({ preventScroll: true });
  }

  return (
    <div className="wagenda">
      <ol className="wstrip">
        {days.map((day, i) => {
          const list = byDay.get(dateKey(day)) || [];
          const today = sameDay(day, now);
          return (
            <li key={dateKey(day)}>
              <button
                type="button"
                className={`wstrip__day ${today ? 'is-today' : ''}`}
                aria-label={`${DOW_LONG[i]} ${day.getDate()}${today ? ', today' : ''}, ${list.length ? `${list.length} event${list.length > 1 ? 's' : ''}` : 'no events'}`}
                onClick={() => jump(day)}
              >
                <span className="wstrip__dow" aria-hidden="true">{DOW_SHORT[i][0]}</span>
                <span className="wstrip__num" aria-hidden="true">{day.getDate()}</span>
                <span className="wstrip__dots" aria-hidden="true">
                  {list.slice(0, 3).map((ev) => (
                    <EventMark key={ev._id} category={ev.category} color={eventColor(ev)} />
                  ))}
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      {days.map((day) => {
        const list = byDay.get(dateKey(day)) || [];
        return (
          <section key={dateKey(day)} id={`agenda-${dateKey(day)}`} tabIndex={-1} className="agenda" aria-label={dayHeading(day, now)}>
            <h2 className="agenda__head caps">{dayHeading(day, now, false)}</h2>
            {list.length ? (
              <AgendaList
                day={day}
                events={list}
                calendarsById={calendarsById}
                selectedId={selectedId}
                onSelect={onSelect}
              />
            ) : onCreate && (
              <button type="button" className="agenda__add" onClick={(e) => onCreate({ day, anchor: e.currentTarget.getBoundingClientRect() })}>
                + add
              </button>
            )}
          </section>
        );
      })}
    </div>
  );
}
