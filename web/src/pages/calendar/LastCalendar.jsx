import { Navigate } from "react-router-dom";
import { KEYS, readJSON } from "../../lib/storage";

// /week, /month, /year → last opened calendar in that view.
export default function LastCalendar({ view }) {
  const id = readJSON(KEYS.lastCalendar, "all");
  return <Navigate to={`/calendar/${id}/${view}`} replace />;
}
