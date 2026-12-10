import '../../styles/mood.css';
import { levelInfo } from '../../lib/mood';

// Ensō ring: the higher the mood, the more closed the ring.
// level 0 / null = dashed "not yet" ring. Decorative unless `label` is given.
export default function MoodRing({
  level, size = 16, inner = false, label, className = '',
}) {
  const info = levelInfo(level);
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={`ring ${info ? '' : 'ring--empty'} ${className}`}
      {...a11y}
    >
      <circle
        className="ring__arc"
        cx="12"
        cy="12"
        r="8.6"
        pathLength="100"
        strokeDasharray={info ? `${info.arc} 100` : '3 4'}
        transform="rotate(115 12 12)"
      />
      {info && inner && (
        <circle
          className="ring__inner"
          cx="12"
          cy="12"
          r="7.5"
          pathLength="100"
          strokeDasharray={`${Math.max(info.arc - 14, 4)} 100`}
          transform="rotate(121 12 12)"
        />
      )}
      {info && <circle className="ring__dot" cx="12" cy="12" r={size > 40 ? 1.4 : 2} />}
    </svg>
  );
}
