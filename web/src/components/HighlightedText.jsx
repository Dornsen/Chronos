import { splitByQuery } from '../utils/highlight';

export default function HighlightedText({ text, query }) {
  // Parts of the string never reorder between renders: the position is the identity.
  return splitByQuery(text, query).map((part, index) => (part.match ? (
    <span className="highlight" key={index}>
      {part.text}
    </span>
  ) : (
    <span key={index}>{part.text}</span>
  )));
}
