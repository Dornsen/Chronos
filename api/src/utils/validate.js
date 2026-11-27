import { badRequest } from './errors.js';

// Exactly 24 hex characters. mongoose.isValidObjectId() is too lenient:
// it also accepts any 12-character string.
const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export function isObjectId(value) {
  return typeof value === 'string' && OBJECT_ID_REGEX.test(value);
}

// Copies only the allowed keys that are present in the body. Anything else
// (isMain, members, _id...) is ignored, so a client cannot change it.
export function pickFields(body, allowed) {
  const result = {};
  if (!body || typeof body !== 'object' || Array.isArray(body)) return result;
  for (const key of allowed) {
    if (Object.hasOwn(body, key)) result[key] = body[key];
  }
  return result;
}

// Throws 400 with a field-level message, e.g. { calendar: 'Invalid calendar id' }.
export function assertObjectId(value, field = 'id') {
  if (!isObjectId(value)) {
    throw badRequest('Validation failed', { [field]: `Invalid ${field} id` });
  }
}
