import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import '../styles/settings.css';
import '../styles/mood-settings.css';
import { confirmDialog } from '../components/ConfirmDialog';
import MoodRing from '../components/mood/MoodRing';
import { deleteMoodHistory, exportMood } from '../api/mood';
import { useAuth } from '../context/AuthContext';
import { LEVELS, moodSettings } from '../lib/mood';

const TOGGLES = [
  { key: 'showOnMonth', name: 'marks in month', extra: 'a ring next to each day number' },
  { key: 'yearMap', name: 'year map', extra: 'mood layer in the year view' },
  { key: 'checkIn', name: 'evening check-in', extra: '“how was today?” card in month' },
];
const TIMES = ['18:00', '19:00', '20:00', '21:00', '22:00', '23:00'];

function Switch({
  checked, onChange, labelledBy, disabled,
}) {
  return (
    <button
      type="button"
      role="switch"
      className="switch"
      aria-checked={checked}
      aria-labelledby={labelledBy}
      disabled={disabled}
      onClick={() => onChange(!checked)}
    >
      <span className="switch__knob" aria-hidden="true" />
    </button>
  );
}

// /settings/mood: the main switch (false hides everything about mood), sub-switches,
// the evening card time, the feelings list, export and deleting the history.
export default function MoodSettings() {
  const { token, user, updateMoodSettings } = useAuth();
  const settings = moodSettings(user);
  const [history, setHistory] = useState(null); // number of logged days
  const [newFeeling, setNewFeeling] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    exportMood(token)
      .then((data) => !cancelled && setHistory(data.entries.length))
      .catch(() => {});
    return () => { cancelled = true; };
  }, [token]);

  async function patch(body) {
    setError('');
    try {
      await updateMoodSettings(body);
    } catch (err) {
      setError(Object.values(err.details || {})[0] || err.message);
    }
  }

  async function addFeeling(e) {
    e.preventDefault();
    const name = newFeeling.trim().toLowerCase();
    if (!name) return;
    if (settings.feelings.some((f) => f.toLowerCase() === name)) {
      setNewFeeling('');
      return;
    }
    await patch({ feelings: [...settings.feelings, name] });
    setNewFeeling('');
  }

  async function download() {
    setBusy(true);
    try {
      const data = await exportMood(token);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `chronos-mood-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function wipe() {
    if (!await confirmDialog({ title: 'Delete your mood history?', text: 'Every logged day goes. Day notes stay.' })) return;
    setBusy(true);
    try {
      await deleteMoodHistory(token);
      setHistory(0);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const historyRow = (
    <div className="mset__row">
      <span className="mset__name">history</span>
      <span className="mset__extra">
        {history === null ? '…' : `${history} day${history === 1 ? '' : 's'}${settings.enabled ? '' : ', hidden'}`}
      </span>
      <span className="mset__btns">
        <button type="button" className="mset__btn" onClick={download} disabled={busy || !history}>export</button>
        <button type="button" className="mset__btn mset__btn--danger" onClick={wipe} disabled={busy || !history}>delete history</button>
      </span>
    </div>
  );

  return (
    <main className="settings mset">
      <header className="settings__header">
        <Link to="/settings">← Settings</Link>
        <div className="mset__head">
          <MoodRing level={4} size={40} />
          <h1 className="settings__title" id="mset-title">Mood</h1>
          <Switch
            checked={settings.enabled}
            labelledBy="mset-title"
            onChange={(enabled) => patch({ enabled })}
          />
        </div>
      </header>

      {error && <p className="settings__error" role="alert">{error}</p>}

      <div className="mset__rows">
        {settings.enabled && (
          <>
            {TOGGLES.map((t) => (
              <div className="mset__row" key={t.key}>
                <span className="mset__name" id={`mset-${t.key}`}>{t.name}</span>
                <span className="mset__extra">{t.extra}</span>
                <Switch
                  checked={settings[t.key]}
                  labelledBy={`mset-${t.key}`}
                  onChange={(value) => patch({ [t.key]: value })}
                />
              </div>
            ))}

            <div className="mset__row">
              <label className="mset__name" htmlFor="mset-time">check-in time</label>
              <span className="mset__extra" />
              <select
                id="mset-time"
                className="mset__select"
                value={settings.checkInTime}
                disabled={!settings.checkIn}
                onChange={(e) => patch({ checkInTime: e.target.value })}
              >
                {[...new Set([...TIMES, settings.checkInTime])].sort().map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>

            <div className="mset__row mset__row--wide">
              <span className="mset__name">scale</span>
              <ul className="mset__scale">
                {LEVELS.map((l) => (
                  <li key={l.level}>
                    <MoodRing level={l.level} size={22} />
                    {l.word}
                  </li>
                ))}
              </ul>
            </div>

            <div className="mset__row mset__row--wide">
              <span className="mset__name" id="mset-feelings">feelings</span>
              <div className="mset__feelings">
                <ul className="mset__chips" aria-labelledby="mset-feelings">
                  {settings.feelings.map((f) => (
                    <li key={f} className="mset__chip">
                      {f}
                      <button
                        type="button"
                        aria-label={`Remove ${f}`}
                        onClick={() => {
                          patch({ feelings: settings.feelings.filter((x) => x !== f) });
                        }}
                      >
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
                {settings.feelings.length < 20 && (
                  <form className="mset__add" onSubmit={addFeeling}>
                    <label className="sr-only" htmlFor="mset-new">New feeling</label>
                    <input
                      id="mset-new"
                      className="mset__input"
                      type="text"
                      maxLength={20}
                      placeholder="+ add"
                      value={newFeeling}
                      onChange={(e) => setNewFeeling(e.target.value)}
                    />
                    {newFeeling.trim() && <button type="submit" className="mset__btn">add</button>}
                  </form>
                )}
              </div>
            </div>

            <div className="mset__row">
              <span className="mset__name">visible to</span>
              <span className="mset__extra mset__lock">
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <rect x="3" y="7" width="10" height="7" fill="none" stroke="currentColor" strokeWidth="1.4" />
                  <path d="M5.5 7V5a2.5 2.5 0 015 0v2" fill="none" stroke="currentColor" strokeWidth="1.4" />
                </svg>
                only you
              </span>
              <span />
            </div>
          </>
        )}
        {historyRow}
      </div>
    </main>
  );
}
