import {
  ACCESS_LABELS,
  CALENDAR_COLOR_OPTIONS,
} from "../utils/constants";
import { getInitials } from "../utils/calendars";

// Права колонка: запрошення, учасники та їхні кольори.
// Колір можна змінити тільки собі (PATCH /calendars/:id/me).
export default function CalendarSharing({
  calendar,
  currentUserId,
  onChangeMyColor,
}) {
  return (
    <section className="sharing">
      <h2 className="sharing__title">Sharing</h2>
      <p className="sharing__hint">
        Each person sees these events in their own color.
      </p>

      {/* Запрошення: на бекенді поки немає ендпоінта, тому форма вимкнена.
          Коли з'явиться — підключимо onSubmit і прибрати disabled. */}
      <form className="invite-form" onSubmit={(e) => e.preventDefault()}>
        <input
          className="field__input invite-form__email"
          type="email"
          name="email"
          placeholder="name@example.com"
          aria-label="Invite by email"
          disabled
        />

        <select
          className="field__input invite-form__access"
          name="role"
          aria-label="Access level"
          defaultValue="editor"
          disabled
        >
          <option value="editor">Can edit</option>
          <option value="viewer">Can view</option>
        </select>

        <button className="button" type="submit" disabled>
          Invite
        </button>
      </form>

      <table className="sharing__table">
        <thead>
          <tr>
            <th scope="col">Person</th>
            <th scope="col">Access</th>
            <th scope="col">Their color</th>
          </tr>
        </thead>

        <tbody>
          {(calendar.members ?? []).map((member) => {
            const isMe = member.user._id === currentUserId;
            const color = member.eventColor ?? calendar.color;
            const isCustomColor =
              member.eventColor &&
              !CALENDAR_COLOR_OPTIONS.some((o) => o.value === member.eventColor);

            return (
              <tr className="person-row" key={member.user._id}>
                <td className="person">
                  <span className="person__avatar" aria-hidden="true">
                    {getInitials(member.user.name)}
                  </span>
                  <span className="person__info">
                    <span className="person__name">
                      {member.user.name}
                      {isMe && " (you)"}
                    </span>
                    <span className="person__email">
                      {isMe ? member.role : member.user.email}
                    </span>
                  </span>
                </td>

                <td className="person__access">{ACCESS_LABELS[member.role]}</td>

                <td className="person__color">
                  {/* --member-color — для CSS: background: var(--member-color) */}
                  <span
                    className="person__swatch"
                    style={{ "--member-color": color }}
                    aria-hidden="true"
                  ></span>

                  {isMe && (
                    <select
                      className="person__color-select"
                      aria-label="My event color"
                      value={member.eventColor ?? ""}
                      onChange={(e) => onChangeMyColor(e.target.value)}
                    >
                      <option value="">Calendar color</option>
                      {CALENDAR_COLOR_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                      {isCustomColor && (
                        <option value={member.eventColor}>Custom</option>
                      )}
                    </select>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <div className="sharing__levels">
        <h3 className="sharing__levels-title">Access levels</h3>
        <p>Owner: everything, including delete.</p>
        <p>Can edit: add, change and remove events.</p>
        <p>Can view: see events and previews only.</p>
      </div>
    </section>
  );
}