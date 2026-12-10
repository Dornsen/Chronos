import {
  useEffect, useMemo, useRef, useState,
} from 'react';
import {
  addDays, addMinutes, dateKey, DOW_LONG, DOW_SHORT, formatDayLong, MONTHS, minutesOfDay,
  sameDay, startOfWeek, timeKey,
} from '../../lib/dates';
import {
  ariaLabel, dayItems, eventColor, layoutAllDay, layoutDay, textOn, timeLabel,
} from '../../lib/events';
import EventMark from '../EventMark';

export const HOUR_H = 42; // px, = --hour-h
const MIN_MINUTES = 36; // min block height
const SNAP = 30;

// Week grid: day header, all-day lanes, 24 h time grid. Overlapping events split the column.
// Click on an empty slot creates an event.
export default function WeekView({
  date, events, calendarsById, now, selectedId, creating, onCreate, onSelect,
}) {
  const weekStart = startOfWeek(date);
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const todayIndex = days.findIndex((d) => sameDay(d, now));
  const [hoverDay, setHoverDay] = useState(null);
  const focusDay = hoverDay ?? todayIndex;
  const scrollRef = useRef(null);

  // recalculate only when the events or the week change (the date as a number is a stable dependency)
  const weekTime = weekStart.getTime();
  const allDayBars = useMemo(() => layoutAllDay(events, new Date(weekTime)), [events, weekTime]);
  const lanes = allDayBars.reduce((m, b) => Math.max(m, b.lane + 1), 0);

  const columns = useMemo(
    () => Array.from({ length: 7 }, (_, i) => {
      const day = addDays(new Date(weekTime), i);
      return layoutDay(dayItems(events, day, MIN_MINUTES));
    }),
    [events, weekTime],
  );

  // Scroll to the current hour if today is in this week, else to the morning.
  const weekKey = dateKey(weekStart);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const hour = todayIndex >= 0 ? Math.max(0, now.getHours() - 2) : 7;
    el.scrollTop = hour * HOUR_H;
    // only when the week changes: the per-minute update of now must not jerk the scroll
  }, [weekKey]);

  function createFromColumn(e, day) {
    if (e.target !== e.currentTarget) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const minutes = Math.floor((((e.clientY - rect.top) / HOUR_H) * 60) / SNAP) * SNAP;
    const start = addMinutes(day, Math.min(minutes, 24 * 60 - SNAP));
    onCreate?.({
      start,
      end: addMinutes(start, 60),
      anchor: {
        left: rect.left, right: rect.right, top: e.clientY - 20, bottom: e.clientY,
      },
    });
  }

  const nowTop = (minutesOfDay(now) / 60) * HOUR_H;

  return (
    <div className="week" onMouseLeave={() => setHoverDay(null)}>
      <div className="week__head">
        <div />
        {days.map((d, i) => {
          const dist = focusDay < 0 ? 1 : Math.abs(i - focusDay);
          return (
            <div
              key={dateKey(d)}
              className={`week__day ${i === todayIndex ? 'is-today' : ''} ${i === focusDay ? 'is-focus' : ''}`}
              style={{ '--dist': dist }}
              onMouseEnter={() => setHoverDay(i)}
            >
              <span className="week__num" aria-hidden="true">{d.getDate()}</span>
              <span className="week__dow" aria-hidden="true">{DOW_SHORT[i]}</span>
              <span className="sr-only">
                {formatDayLong(d)}
                {i === todayIndex ? ', today' : ''}
              </span>
            </div>
          );
        })}
      </div>

      <div className="week__allday" style={{ '--lanes': Math.max(1, lanes) }}>
        <div className="week__allday-label">all day</div>
        {days.map((d, i) => (
          // a click on an empty spot is quick create for the mouse;
          // from the keyboard events are created with the "new event" button or the n key
          <div
            key={dateKey(d)}
            className="week__allday-cell"
            style={{ gridColumn: i + 2 }}
            onClick={(e) => {
              const anchor = e.currentTarget.getBoundingClientRect();
              onCreate?.({ start: d, allDay: true, anchor });
            }}
          />
        ))}
        {allDayBars.map(({
          ev, startCol, endCol, lane,
        }) => {
          const bg = eventColor(ev);
          return (
            <button
              key={ev._id}
              type="button"
              className={`wbar ${selectedId === ev._id ? 'is-selected' : ''}`}
              style={{
                gridColumn: `${startCol + 2} / ${endCol + 3}`, gridRow: lane + 1, background: bg, color: textOn(bg),
              }}
              aria-label={ariaLabel(ev, calendarsById[ev.calendar]?.name)}
              onClick={(e) => onSelect(ev, e.currentTarget.getBoundingClientRect())}
            >
              <EventMark category={ev.category} color="currentColor" />
              <span className="wbar__name">{ev.name}</span>
            </button>
          );
        })}
      </div>

      <div className="week__scroll" ref={scrollRef}>
        <div className="week__body" style={{ height: 24 * HOUR_H }}>
          <div className="week__hours" aria-hidden="true">
            {Array.from({ length: 23 }, (_, h) => (
              <div key={h} className="week__hour" style={{ top: (h + 1) * HOUR_H }}>
                {String(h + 1).padStart(2, '0')}
                :00
              </div>
            ))}
            {todayIndex >= 0 && (
              <div className="week__nowlabel" style={{ top: nowTop }}>{timeKey(now)}</div>
            )}
          </div>

          {days.map((day, i) => (
            // as above: click-to-create is for the mouse, the keyboard has n
            <div
              key={dateKey(day)}
              className={`week__col ${i === focusDay ? 'is-focus' : ''} ${i > 4 ? 'is-weekend' : ''}`}
              onMouseEnter={() => setHoverDay(i)}
              onClick={(e) => createFromColumn(e, day)}
              role="group"
              aria-label={`${DOW_LONG[i]}, ${day.getDate()} ${MONTHS[day.getMonth()]}`}
            >
              {creating && !creating.allDay && sameDay(creating.start, day) && (
                <div
                  className="wghost"
                  aria-hidden="true"
                  style={{
                    top: (minutesOfDay(creating.start) / 60) * HOUR_H,
                    height: HOUR_H * ((creating.end - creating.start) / 3600000 || 1),
                  }}
                >
                  + New
                </div>
              )}

              {columns[i].map(({
                ev, top, bottom, col, cols, span, realBottom,
              }) => {
                const block = ev.category === 'arrangement' && realBottom > top;
                const height = ((bottom - top) / 60) * HOUR_H - 2;
                const bg = eventColor(ev);
                const style = {
                  top: (top / 60) * HOUR_H + 1,
                  height,
                  left: `calc(${(col / cols) * 100}% + 2px)`,
                  width: `calc(${(span / cols) * 100}% - 4px)`,
                  ...(block ? { background: bg, color: textOn(bg) } : { '--ev': bg }),
                };
                return (
                  <button
                    key={ev._id}
                    type="button"
                    className={`wev ${block ? 'wev--block' : 'wev--point'} ${selectedId === ev._id ? 'is-selected' : ''} ${ev.category === 'task' && ev.done ? 'is-done' : ''}`}
                    style={style}
                    aria-label={ariaLabel(ev, calendarsById[ev.calendar]?.name)}
                    title={`${ev.name} · ${timeLabel(ev)}`}
                    onClick={(e) => onSelect(ev, e.currentTarget.getBoundingClientRect())}
                  >
                    <span className="wev__line">
                      <EventMark category={ev.category} color={block ? 'currentColor' : bg} />
                      <span className="wev__name">{ev.name}</span>
                    </span>
                    {block && height >= 40 && <span className="wev__time">{timeLabel(ev)}</span>}
                  </button>
                );
              })}

              {i === todayIndex && (
                <div className="week__now" aria-hidden="true" style={{ top: nowTop }} />
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
