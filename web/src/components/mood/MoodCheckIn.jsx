import { useEffect, useId, useState } from 'react';
import { Link } from 'react-router-dom';

import { deleteMood, saveMood } from '../../api/mood';
import {
  createNote, deleteNote, getNotes, updateNote,
} from '../../api/notes';
import { useAuth } from '../../context/AuthContext';
import {
  dateKey, DOW_SHORT, MONTHS, sameDay,
} from '../../lib/dates';
import { LEVELS, levelWord, moodSettings } from '../../lib/mood';
import MoodRing from './MoodRing';

// Paper card "how was today?": level, feelings, a note for the day.
// entry is the current entry of the day (or null). onSaved(entry | null) runs after save / skip.
export default function MoodCheckIn({
  day, entry, onSaved, onClose, showDayLink = true,
}) {
  const { token, user } = useAuth();
  const id = useId();
  const key = dateKey(day);
  const isToday = sameDay(day, new Date());
  const feelingsList = moodSettings(user).feelings;

  const [level, setLevel] = useState(entry?.level || 0);
  const [feelings, setFeelings] = useState(entry?.feelings || []);
  const [note, setNote] = useState(null); // day note from the API
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    getNotes(token, { from: key, to: key })
      .then((data) => {
        if (cancelled) return;
        const first = data.notes.find((n) => n.target === 'day') || null;
        setNote(first);
        setText(first?.text || '');
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [token, key]);

  function toggleFeeling(name) {
    setFeelings((prev) => (prev.includes(name) ? prev.filter((f) => f !== name) : [...prev, name]));
  }

  async function saveNote() {
    const value = text.trim();
    if (note && !value) await deleteNote(token, note._id);
    else if (note && value !== note.text) await updateNote(token, note._id, value);
    else if (!note && value) await createNote(token, { target: 'day', date: key, text: value });
  }

  async function save() {
    setSaving(true);
    setError('');
    try {
      let saved = entry || null;
      if (level) saved = (await saveMood(token, key, { level, feelings })).entry;
      await saveNote();
      onSaved?.(saved);
      onClose?.();
    } catch (err) {
      setError(Object.values(err.details || {})[0] || err.message);
    } finally {
      setSaving(false);
    }
  }

  async function skip() {
    setSaving(true);
    setError('');
    try {
      if (entry) await deleteMood(token, key);
      onSaved?.(null);
      onClose?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const word = level ? levelWord(level) : 'not yet';
  const dayLabel = `${DOW_SHORT[(day.getDay() + 6) % 7]} ${day.getDate()} ${MONTHS[day.getMonth()].slice(0, 3).toUpperCase()}`;

  return (
    <section className="checkin" aria-labelledby={`${id}-q`}>
      <div className="checkin__glow" aria-hidden="true" />
      <div className="checkin__top caps">
        <span>{dayLabel}</span>
        {showDayLink ? (
          <Link to={`/day/${key}`} className="checkin__day">
            {isToday ? 'today' : 'day'}
            {' '}
            →
          </Link>
        ) : (
          isToday && <span>TODAY</span>
        )}
        {onClose && (
          <button type="button" className="checkin__close" onClick={onClose} aria-label="Close">×</button>
        )}
      </div>

      <div className={`checkin__big ${level ? '' : 'is-empty'}`} aria-hidden="true">
        <MoodRing level={level} size={132} inner className="checkin__ring checkin__ring--blur" />
        <MoodRing level={level} size={132} inner className="checkin__ring" />
        <span className="checkin__word">{word}</span>
      </div>

      <fieldset className="checkin__levels">
        <legend id={`${id}-q`} className="checkin__q">{isToday ? 'how was today?' : 'how was this day?'}</legend>
        <div className="checkin__opts">
          {LEVELS.map((l) => (
            <label key={l.level} className={`checkin__opt ${level === l.level ? 'is-on' : ''}`}>
              <input
                type="radio"
                name={`${id}-level`}
                value={l.level}
                checked={level === l.level}
                onChange={() => setLevel(l.level)}
              />
              <MoodRing level={l.level} size={30} />
              <span>{l.word}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {feelingsList.length > 0 && (
        <div className="checkin__block">
          <div className="checkin__label caps" id={`${id}-f`}>Feels</div>
          <div className="checkin__chips" role="group" aria-labelledby={`${id}-f`}>
            {feelingsList.map((f) => (
              <button
                key={f}
                type="button"
                className="checkin__chip"
                aria-pressed={feelings.includes(f)}
                onClick={() => toggleFeeling(f)}
              >
                {f}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="checkin__block">
        <label className="checkin__label caps" htmlFor={`${id}-n`}>Note for the day</label>
        <textarea
          id={`${id}-n`}
          className="checkin__note"
          rows={3}
          maxLength={2000}
          placeholder="one line is enough"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </div>

      {error && <p className="checkin__error" role="alert">{error}</p>}

      <div className="checkin__actions">
        <button type="button" className="checkin__btn" onClick={skip} disabled={saving}>
          {isToday ? 'skip today' : 'clear'}
        </button>
        <button
          type="button"
          className="checkin__btn checkin__btn--save"
          onClick={save}
          disabled={saving || (!level && !text.trim() && !note)}
        >
          {saving ? 'saving…' : 'save'}
        </button>
      </div>
    </section>
  );
}
