import { Link, useNavigate } from "react-router-dom";

import "../styles/calendars.css";
import CalendarCreateForm from "../components/CalendarCreateForm";
import { useCalendars } from "../hooks/useCalendars";

// /calendars/new — окрема сторінка створення календаря.
// Запит іде на бекенд: POST /api/calendars { name, description, color }.
export default function CalendarCreate() {
  const navigate = useNavigate();
  const { create } = useCalendars();

  async function handleCreate(body) {
    const calendar = await create(body);
    navigate(`/calendars/${calendar._id}`);
  }

  return (
    <main className="calendars">
      <header className="calendars__header">
        <Link to="/calendars">← Back</Link>
        <h1>New calendar</h1>
      </header>

      <CalendarCreateForm onCreate={handleCreate} />
    </main>
  );
}