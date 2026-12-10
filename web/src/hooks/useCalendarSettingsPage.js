import { useParams } from 'react-router-dom';

import { useAuth } from '../context/AuthContext';
import { useCalendar } from './useCalendar';
import { useCalendars } from './useCalendars';
import { useTransitionNavigate } from './useTransitionNavigate';

// Все, що потрібно сторінці налаштувань: список календарів (сайдбар),
// вибраний календар і дії над ним.
export function useCalendarSettingsPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useTransitionNavigate();

  const list = useCalendars({ live: true });
  const current = useCalendar(id, { onChanged: list.reload });

  // Створили календар — одразу відкриваємо його налаштування
  async function createAndOpen(body) {
    const created = await list.create(body);
    navigate(`/calendars/${created._id}`);
  }

  return {
    activeId: id,
    currentUserId: user?._id,
    calendars: list.calendars,
    calendarsLoading: list.loading,
    calendarsError: list.error,
    createAndOpen,
    reloadCalendars: list.reload,
    ...current,
  };
}
