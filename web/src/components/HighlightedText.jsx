import { splitByQuery } from '../utils/highlight';

export default function HighlightedText({ text, query }) {
  // Частини рядка не переставляються між рендерами: позиція і є ідентичність.
  return splitByQuery(text, query).map((part, index) => (part.match ? (
    <span className="highlight" key={index}>
      {part.text}
    </span>
  ) : (
    <span key={index}>{part.text}</span>
  )));
}
