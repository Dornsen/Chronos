import '../styles/calendar-sharing.css';
import InviteForm from './InviteForm';
import MemberRow from './MemberRow';

export default function CalendarSharing({
  calendar,
  currentUserId,
  onChangeMyColor,
  onInvite,
  onChangeRole,
  onRemoveMember,
  onLeave,
  error,
}) {
  if (calendar.isMain || calendar.isHolidays) return null;

  const isOwner = calendar.role === 'owner';
  const canInvite = isOwner;
  const canLeave = !isOwner;

  return (
    <section className="sharing" id="sharing">
      <h2 className="sharing__title">Sharing</h2>
      <p className="sharing__hint">
        Each person sees these events in their own color.
      </p>

      {error && (
        <p className="sharing__error" role="alert">
          {error}
        </p>
      )}

      {canInvite && <InviteForm onInvite={onInvite} />}

      <table className="sharing__table">
        <thead>
          <tr>
            <th scope="col">Person</th>
            <th scope="col">Access</th>
            <th scope="col">Their color</th>
            {isOwner && <th scope="col">Manage</th>}
          </tr>
        </thead>

        <tbody>
          {(calendar.members ?? []).map((member) => (
            <MemberRow
              key={member.user._id}
              member={member}
              calendarColor={calendar.color}
              isMe={member.user._id === currentUserId}
              isOwner={isOwner}
              onChangeRole={onChangeRole}
              onChangeMyColor={onChangeMyColor}
              onRemove={onRemoveMember}
            />
          ))}
        </tbody>
      </table>

      {canLeave && (
        <div className="sharing__leave">
          <button
            className="button button--danger"
            type="button"
            onClick={onLeave}
          >
            Leave calendar
          </button>
        </div>
      )}

      <div className="sharing__levels">
        <h3 className="sharing__levels-title">Access levels</h3>
        <p>Owner: everything, including delete.</p>
        <p>Can edit: add, change and remove events.</p>
        <p>Can view: see events and previews only.</p>
      </div>
    </section>
  );
}
