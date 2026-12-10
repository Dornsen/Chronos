import { DEFAULT_CALENDAR_COLOR } from '../utils/constants';
import { validateCalendar } from '../utils/formValidation';
import { useForm } from './useForm';

// Creating a new calendar
export function useCalendarCreateForm(onCreate) {
  return useForm({
    initialValues: {
      name: '',
      description: '',
      color: DEFAULT_CALENDAR_COLOR,
    },
    validate: validateCalendar,
    resetOnSuccess: true,
    onSubmit: (values) => onCreate({
      name: values.name.trim(),
      description: values.description.trim(),
      color: values.color,
    }),
  });
}

// Shared settings (name / description / color): only the owner changes them.
// The holidays calendar can only change its color.
export function useCalendarGeneralForm(calendar, onUpdate) {
  const canEdit = calendar.role === 'owner';
  const nameLocked = calendar.isHolidays;

  const form = useForm({
    initialValues: {
      name: calendar.name,
      description: calendar.description ?? '',
      color: calendar.color,
    },
    validate: (values) => validateCalendar(nameLocked ? { color: values.color } : values),
    onSubmit: (values) => onUpdate(
      nameLocked
        ? { color: values.color }
        : {
          name: values.name.trim(),
          description: values.description.trim(),
          color: values.color,
        },
    ),
  });

  return { ...form, canEdit, nameLocked };
}
