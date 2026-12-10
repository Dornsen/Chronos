// Event type marker: arrangement = circle, reminder = diamond, task = square.
export default function EventMark({ category, color, className = '' }) {
  return (
    <span
      aria-hidden="true"
      className={`mark mark--${category} ${className}`}
      style={color ? { '--mark-color': color } : undefined}
    />
  );
}
