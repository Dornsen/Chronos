import {
  useId, useMemo, useRef, useState,
} from 'react';

import '../styles/holidays.css';
import { useAuth } from '../context/AuthContext';
import { useEvents } from '../hooks/useEvents';
import { addDays, startOfDay } from '../lib/dates';

// Countries Nager.Date has holidays for. The first ones are the most common for us.
const PINNED = ['GE', 'UA', 'PL', 'DE', 'GB', 'US', 'FR'];
const OTHERS = [
  'AD', 'AL', 'AM', 'AR', 'AT', 'AU', 'AX', 'BA', 'BB', 'BE', 'BG', 'BJ', 'BO',
  'BR', 'BS', 'BW', 'BY', 'BZ', 'CA', 'CH', 'CL', 'CN', 'CO', 'CR', 'CU', 'CY',
  'CZ', 'DK', 'DO', 'EC', 'EE', 'EG', 'ES', 'FI', 'FO', 'GA', 'GD', 'GG', 'GI',
  'GL', 'GM', 'GR', 'GT', 'GY', 'HK', 'HN', 'HR', 'HT', 'HU', 'ID', 'IE', 'IM',
  'IS', 'IT', 'JE', 'JM', 'JP', 'KR', 'KZ', 'LI', 'LS', 'LT', 'LU', 'LV', 'MA',
  'MC', 'MD', 'ME', 'MG', 'MK', 'MN', 'MS', 'MT', 'MX', 'MZ', 'NA', 'NE', 'NG',
  'NI', 'NL', 'NO', 'NZ', 'PA', 'PE', 'PG', 'PH', 'PR', 'PT', 'PY', 'RO', 'RS',
  'SE', 'SG', 'SI', 'SJ', 'SK', 'SM', 'SR', 'SV', 'TN', 'TR', 'UY', 'VA', 'VE',
  'VN', 'ZA', 'ZW',
];

const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });
const countryName = (code) => {
  try {
    return regionNames.of(code) || code;
  } catch {
    return code;
  }
};

const COUNTRIES = [
  ...PINNED.map((code) => ({ code, name: countryName(code) })),
  ...OTHERS.map((code) => ({ code, name: countryName(code) }))
    .sort((a, b) => a.name.localeCompare(b.name)),
];

const dayFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });

function RegionPicker({ value, onChange, disabled }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const buttonRef = useRef(null);
  const listRef = useRef(null);

  const options = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return COUNTRIES;
    return COUNTRIES.filter(
      (c) => c.name.toLowerCase().includes(q) || c.code.toLowerCase() === q,
    );
  }, [query]);

  function show() {
    setQuery('');
    setActive(Math.max(0, COUNTRIES.findIndex((c) => c.code === value)));
    setOpen(true);
  }

  function close(focusButton = true) {
    setOpen(false);
    if (focusButton) buttonRef.current?.focus();
  }

  function pick(code) {
    close();
    if (code !== value) onChange(code);
  }

  function scrollTo(index) {
    listRef.current?.children[index]?.scrollIntoView({ block: 'nearest' });
  }

  function onKeyDown(e) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      const next = Math.min(options.length - 1, Math.max(0, active + step));
      setActive(next);
      scrollTo(next);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (options[active]) pick(options[active].code);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      close();
    }
  }

  return (
    <div
      className={`region ${open ? 'is-open' : ''}`}
      onBlur={(e) => {
        if (open && !e.currentTarget.contains(e.relatedTarget)) close(false);
      }}
    >
      <span className="region__label" id={`${id}-label`}>Region</span>
      <button
        ref={buttonRef}
        type="button"
        className="region__button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={`${id}-label ${id}-value`}
        // aria-disabled, not disabled: focus stays on the button while saving
        aria-disabled={disabled || undefined}
        onClick={() => {
          if (disabled) return;
          if (open) close();
          else show();
        }}
      >
        <span id={`${id}-value`}>{countryName(value)}</span>
        <span className="region__chevron" aria-hidden="true" />
      </button>

      {open && (
        <div className="region__panel">
          <input
            // focus goes to search right after the list opens (like a native select)
            autoFocus
            className="region__search"
            type="search"
            placeholder="search country"
            aria-label="Search country"
            role="combobox"
            aria-expanded="true"
            aria-controls={`${id}-list`}
            aria-activedescendant={options[active] ? `${id}-${options[active].code}` : undefined}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
          />
          <ul ref={listRef} className="region__list" id={`${id}-list`} role="listbox" aria-label="Countries">
            {options.map((c, i) => (
              // the keyboard drives the list through the search field (aria-activedescendant)
              <li
                key={c.code}
                id={`${id}-${c.code}`}
                role="option"
                aria-selected={c.code === value}
                className={`region__option ${i === active ? 'is-active' : ''}`}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActive(i)}
                onClick={() => pick(c.code)}
              >
                <span className="region__code" aria-hidden="true">{c.code}</span>
                <span className="region__name">{c.name}</span>
              </li>
            ))}
            {!options.length && <li className="region__empty">No matches</li>}
          </ul>
        </div>
      )}
    </div>
  );
}

// Upcoming holidays of the Holidays calendar.
export function HolidaysUpcoming({ calendar, region }) {
  const [from] = useState(() => startOfDay(new Date()));
  const to = useMemo(() => addDays(from, 366), [from]);
  const ids = useMemo(() => [calendar._id], [calendar._id]);
  const { events, loaded } = useEvents(from, to, ids);

  const upcoming = useMemo(() => {
    const seen = new Set();
    return events
      .filter((ev) => ev.lastDay >= from)
      .sort((a, b) => a.startsAt - b.startsAt)
      .filter((ev) => {
        const key = `${ev.name}|${ev.startsAt.getTime()}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, 6);
  }, [events, from]);

  return (
    <section className="holidays-next" aria-labelledby="holidays-next-title">
      <h2 className="holidays-next__title" id="holidays-next-title">
        Coming up ·
        {' '}
        {countryName(region)}
      </h2>
      {loaded && !upcoming.length && <p className="holidays-next__empty">Nothing this year</p>}
      <ul className="holidays-next__list" style={{ '--holiday': calendar.color }}>
        {upcoming.map((ev) => (
          <li key={ev._id} className="holidays-next__item">
            <span className="holidays-next__mark" aria-hidden="true" />
            <time className="holidays-next__date" dateTime={ev.start.slice(0, 10)}>
              {dayFormat.format(ev.startsAt).toLowerCase()}
            </time>
            <span className="holidays-next__name">{ev.name}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

// The region is saved in the profile: the API switches the holidays and the calendar name itself.
export function HolidaysRegion({ onChanged }) {
  const { user, updateProfile } = useAuth();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function change(region) {
    setSaving(true);
    setError('');
    try {
      await updateProfile({ region });
      await onChanged?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="holidays-region">
      <RegionPicker value={user?.region || 'UA'} onChange={change} disabled={saving} />
      {error && <p className="holidays-region__error" role="alert">{error}</p>}
    </div>
  );
}
