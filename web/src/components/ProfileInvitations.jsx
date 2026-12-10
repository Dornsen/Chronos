import { Link } from 'react-router-dom';

import { useMyInvitations } from '../hooks/useMyInvitations';
import { normalizeEvent, whenLabel } from '../lib/events';

// "Invitations" block of the profile panel: pending event invitations with accept / decline.
export default function ProfileInvitations({ onNavigate }) {
  const {
    invitations, loading, error, busyId, answer,
  } = useMyInvitations();

  return (
    <section className="profile-panel__section" aria-label="Invitations">
      <p className="profile-panel__eyebrow">Invitations</p>

      {loading && <p>Loading...</p>}

      {error && (
        <p className="profile-panel__error" role="alert">
          {error}
        </p>
      )}

      {!loading && invitations.length === 0 && !error && (
        <p className="profile-panel__empty">No pending invitations.</p>
      )}

      <ul className="invitations">
        {invitations.map((raw) => {
          const event = normalizeEvent(raw);
          const busy = busyId === event._id;

          return (
            <li className="invitation" key={event._id}>
              <Link
                className="invitation__title"
                to={`/events/${event._id}`}
                onClick={onNavigate}
              >
                {event.name}
              </Link>
              <span className="invitation__when">{whenLabel(event)}</span>
              {event.creator?.name && (
                <span className="invitation__from">
                  from
                  {event.creator.name}
                </span>
              )}

              <div className="invitation__actions">
                <button
                  className="invitation__decline"
                  type="button"
                  onClick={() => answer(event._id, 'declined')}
                  disabled={busy}
                >
                  Decline
                </button>
                <button
                  className="invitation__accept"
                  type="button"
                  onClick={() => answer(event._id, 'accepted')}
                  disabled={busy}
                >
                  Accept
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
