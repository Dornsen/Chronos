
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateLogin({ email, password }) {
  const errors = {};

  if (!email.trim()) {
    errors.email = "Email is required";
  } else if (!EMAIL_REGEX.test(email.trim())) {
    errors.email = "Invalid email";
  }

  if (!password) {
    errors.password = "Password is required";
  } else if (new TextEncoder().encode(password).length > 72) {
    errors.password = "Password is too long";
  }

  return errors;
}

export function validateRegister({
  name,
  email,
  password,
  region,
}) {
  const errors = {};

  if (!name.trim()) {
    errors.name = "Name is required";
  } else if (name.trim().length < 2) {
    errors.name = "Name must be at least 2 characters";
  } else if (name.trim().length > 50) {
    errors.name = "Name must be at most 50 characters";
  }

  if (!email.trim()) {
    errors.email = "Email is required";
  } else if (!EMAIL_REGEX.test(email.trim())) {
    errors.email = "Invalid email";
  }

  if (!password) {
    errors.password = "Password is required";
  } else if (password.length < 8) {
    errors.password = "Password must be at least 8 characters";
  } else if (new TextEncoder().encode(password).length > 72) {
    errors.password = "Password must be at most 72 bytes";
  }

  if (region && !/^[a-zA-Z]{2}$/.test(region)) {
    errors.region = "Region must be a 2-letter country code";
  }

  return errors;
}
