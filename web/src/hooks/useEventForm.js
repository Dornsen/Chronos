import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import { createEvent, inviteToEvent } from '../api/events';
import { useAuth } from '../context/AuthContext';
import { EMAIL_REGEX, REMINDER_OPTIONS } from '../utils/constants';
import { validateEvent } from '../utils/formValidation';
import { buildEventPayload } from '../utils/eventPayload';
import { useCalendars } from './useCalendars';
import { useForm } from './useForm';
import { useTransitionNavigate } from './useTransitionNavigate';

export function useEventForm() {
  const { token } = useAuth();
  const navigate = useTransitionNavigate();
  const [params] = useSearchParams();
  const { calendars, loading: calendarsLoading, error: calendarsError } = useCalendars();

  const writableCalendars = useMemo(
    () => calendars.filter(
      (c) => !c.isHolidays && (c.role === 'owner' || c.role === 'editor'),
    ),
    [calendars],
  );

  // Invitees are collected as drafts and sent right after the event exists.
  const [invitees, setInvitees] = useState([]);
  // Set when the event was created but some invitations failed.
  const [created, setCreated] = useState(null);

  const form = useForm({
    initialValues: initialFromParams(params),
    validate: validateEvent,
    onSubmit: async (values) => {
      const data = await createEvent(token, buildEventPayload(values));
      const eventId = data.event._id;

      // Invitations in parallel; each error is remembered separately
      const results = await Promise.allSettled(
        invitees.map(({ email }) => inviteToEvent(token, eventId, email)),
      );
      const failures = results
        .map((r, i) => ({ r, email: invitees[i].email }))
        .filter(({ r }) => r.status === 'rejected')
        .map(({ r, email }) => ({ email, message: r.reason.details?.email || r.reason.message }));

      if (failures.length === 0) {
        // Open the calendar of this event on its date, with the preview
        // (replace: "back" does not return to the filled form)
        navigate(`/events/${eventId}`, { replace: true });
        return;
      }

      // Keep only the ones that failed; the event itself already exists.
      setInvitees((prev) => prev.filter((i) => failures.some((f) => f.email === i.email)));
      setCreated({ id: eventId, failures });
    },
  });

  function addDraftInvitee(rawEmail) {
    const email = rawEmail.trim().toLowerCase();

    if (!EMAIL_REGEX.test(email)) throw new Error('Enter a valid email');
    if (invitees.some((i) => i.email === email)) {
      throw new Error('Already on the list');
    }
    if (invitees.length >= 50) {
      throw new Error('You can invite up to 50 people');
    }

    setInvitees((prev) => [...prev, { email, status: 'draft' }]);
    return { emailSent: true };
  }

  function removeDraftInvitee(email) {
    setInvitees((prev) => prev.filter((i) => i.email !== email));
  }

  const { values, setValue, setValues } = form;

  useEffect(() => {
    if (!values.calendar && writableCalendars.length > 0) {
      const main = writableCalendars.find((c) => c.isMain);
      setValue('calendar', (main ?? writableCalendars[0])._id);
    }
  }, [writableCalendars, values.calendar, setValue]);

  function handleAllDayChange(e) {
    setValues((prev) => ({
      ...prev,
      allDay: e.target.checked,
      start: '',
      end: '',
    }));
  }

  return {
    ...form,
    handleAllDayChange,
    writableCalendars,
    calendarsLoading,
    calendarsError,
    invitees,
    addDraftInvitee,
    removeDraftInvitee,
    created,
  };
}

// Prefill from QuickCreate "More options":
// ?calendar&category&name&date=YYYY-MM-DD&allDay&start=HH:mm&end=HH:mm&reminder=<minutes>
function initialFromParams(params) {
  const date = params.get('date') || '';
  const allDay = params.get('allDay') === 'true';
  const start = params.get('start');
  const end = params.get('end');
  const category = params.get('category');
  const reminder = params.get('reminder') || '';
  return {
    calendar: params.get('calendar') || '',
    category: ['arrangement', 'reminder', 'task'].includes(category) ? category : 'arrangement',
    name: params.get('name') || '',
    description: '',
    allDay,
    start: startValue(date, allDay, start),
    end: date && !allDay && end ? `${date}T${end}` : '',
    location: '',
    color: '',
    reminder: REMINDER_OPTIONS.some((o) => o.value === reminder) ? reminder : '',
  };
}

function startValue(date, allDay, start) {
  if (!date) return '';
  return allDay ? date : `${date}T${start || '09:00'}`;
}
