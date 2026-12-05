import { ACCESS_LABELS, CALENDAR_COLOR_OPTIONS } from "../utils/constants";
import { getInitials } from "../utils/calendars";

export default function MemberRow({
  member,
  calendarColor,
  isMe,
  isOwner,
  onChangeRole,
  onChangeMyColor,
  onRemove,
}) {
  const isMemberOwner = member.role === "owner";
  const color = member.eventColor ?? calendarColor;
  const isCustomColor =
    member.eventColor &&
    !CALENDAR_COLOR_OPTIONS.some((o) => o.value === member.eventColor);

  return (
    <tr className="person-row">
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

      <td className="person__access">
        {isOwner && !isMemberOwner ? (
          <select
            className="person__role-select"
            aria-label={`Access level for ${member.user.name}`}
            value={member.role}
            onChange={(e) => onChangeRole(member.user._id, e.target.value)}
          >
            <option value="editor">{ACCESS_LABELS.editor}</option>
            <option value="viewer">{ACCESS_LABELS.viewer}</option>
          </select>
        ) : (
          ACCESS_LABELS[member.role]
        )}
      </td>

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
            {isCustomColor && <option value={member.eventColor}>Custom</option>}
          </select>
        )}
      </td>

      {isOwner && (
        <td className="person__manage">
          {!isMemberOwner && (
            <button
              className="button button--danger person__remove"
              type="button"
              onClick={() => onRemove(member.user._id)}
              aria-label={`Remove ${member.user.name}`}
            >
              Remove
            </button>
          )}
        </td>
      )}
    </tr>
  );
}