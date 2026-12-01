import "../styles/calendars.css";
import CalendarCreateForm from "../components/CalendarCreateForm";
import { useCalendars } from "../hooks/useCalendars";
import { useTransitionNavigate } from "../hooks/useTransitionNavigate";

// /calendars/new — окрема сторінка створення календаря.
// Запит іде на бекенд: POST /api/calendars { name, description, color }.
export default function CalendarCreate() {
  const navigate = useTransitionNavigate();
  const { create } = useCalendars();

  async function handleCreate(body) {
    const calendar = await create(body);
    navigate(`/calendars/${calendar._id}`);
  }

  return (
    <main className="calendars">
      <header className="calendars__header">
        <button
          type="button"
          className="calendars__back"
          onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate("/"))}
        >
          ← Back
        </button>
        <h1>New calendar</h1>
      </header>

      <CalendarCreateForm onCreate={handleCreate} />
    </main>
  );
}