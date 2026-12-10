import {
  EMAIL_REGEX,
  EVENT_CATEGORIES,
  HEX_COLOR_REGEX,
} from './constants';

const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_BYTES = 72;

const LOGIN_REGEX = /^[A-Za-z0-9_]{3,30}$/;

function checkNewPassword(password) {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters`;
  }
  if (new TextEncoder().encode(password).length > MAX_PASSWORD_BYTES) {
    return `Password must be at most ${MAX_PASSWORD_BYTES} bytes`;
  }
  return '';
}

export function validatePasswordChange({ currentPassword, newPassword }) {
  const errors = {};

  if (!currentPassword) errors.currentPassword = 'Enter your current password';
  const newError = checkNewPassword(newPassword);
  if (newError) errors.newPassword = newError;
  else if (newPassword === currentPassword) {
    errors.newPassword = 'New password must differ from the current one';
  }

  return errors;
}

export function validateDeleteAccount({ password }) {
  return password ? {} : { password: 'Enter your password' };
}

export function validateLogin({ login, password }) {
  const errors = {};

  if (!login.trim()) errors.login = 'Enter your login or email';
  if (!password) errors.password = 'Password is required';

  return errors;
}

export function validateRegister({
  name, email, login, password, region,
}) {
  const errors = {};
  const trimmedName = name.trim();

  if (trimmedName.length < 2 || trimmedName.length > 50) {
    errors.name = 'Name must be 2–50 characters';
  }
  if (!EMAIL_REGEX.test(email.trim())) errors.email = 'Enter a valid email';
  if (!LOGIN_REGEX.test(login.trim())) {
    errors.login = '3–30 characters: letters, digits, _';
  }

  const passwordError = checkNewPassword(password);
  if (passwordError) errors.password = passwordError;

  if (!/^[A-Za-z]{2}$/.test(region.trim())) {
    errors.region = 'Use a 2-letter country code, e.g. UA';
  }

  return errors;
}

export function validateCalendar({ name, description, color }) {
  const errors = {};

  if (name !== undefined) {
    const trimmed = name.trim();
    if (trimmed.length < 1 || trimmed.length > 100) {
      errors.name = 'Name must be 1–100 characters';
    }
  }
  if (description !== undefined && description.trim().length > 500) {
    errors.description = 'Description must be at most 500 characters';
  }
  if (color !== undefined && !HEX_COLOR_REGEX.test(color)) {
    errors.color = 'Color must be a hex value like #3b82f6';
  }

  return errors;
}

export function validateMySettings({ useOwnColor, eventColor }) {
  const errors = {};

  if (useOwnColor && !HEX_COLOR_REGEX.test(eventColor)) {
    errors.eventColor = 'Color must be a hex value like #3b82f6';
  }

  return errors;
}

export function validateEvent(values) {
  const errors = {};
  const {
    calendar, category, name, description, allDay, start, end, location,
  } = values;

  if (!calendar) errors.calendar = 'Choose a calendar';
  if (!EVENT_CATEGORIES.includes(category)) errors.category = 'Choose a category';

  const trimmedName = name.trim();
  if (!trimmedName) errors.name = 'Event name is required';
  else if (trimmedName.length > 150) errors.name = 'Name must be at most 150 characters';

  if (description.trim().length > 2000) {
    errors.description = 'Description must be at most 2000 characters';
  }
  if (location.trim().length > 200) {
    errors.location = 'Location must be at most 200 characters';
  }

  if (!start) {
    errors.start = 'Start date is required';
  } else if (end && category === 'arrangement') {
    const isBefore = allDay ? end < start : new Date(end) < new Date(start);
    if (isBefore) errors.end = 'End date cannot be before start date';
  }

  return errors;
}

export function validateSearch({ q }) {
  const errors = {};
  const trimmed = q.trim();

  if (!trimmed) errors.q = 'Search text is required';
  else if (trimmed.length > 100) errors.q = 'Search text must be at most 100 characters';

  return errors;
}

export function validateInvite({ email }) {
  const errors = {};

  if (!EMAIL_REGEX.test(email.trim())) errors.email = 'Enter a valid email';

  return errors;
}

export function validateProfile({
  name, login, region, avatar,
}) {
  const errors = {};
  const trimmedName = name.trim();

  if (trimmedName.length < 2 || trimmedName.length > 50) {
    errors.name = 'Name must be 2–50 characters';
  }
  if (login.trim() && !LOGIN_REGEX.test(login.trim())) {
    errors.login = '3–30 characters: letters, digits, _';
  }
  if (!/^[A-Za-z]{2}$/.test(region.trim())) {
    errors.region = 'Use a 2-letter country code, e.g. UA';
  }
  const url = avatar.trim();
  if (url && (url.length > 500 || !/^https?:\/\//i.test(url))) {
    errors.avatar = 'Use an image link (http/https), up to 500 characters';
  }

  return errors;
}
