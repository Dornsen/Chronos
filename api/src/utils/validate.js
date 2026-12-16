import { badRequest } from './errors.js';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export function isObjectId(value) {
  return typeof value === 'string' && OBJECT_ID_REGEX.test(value);
}

export function pickFields(body, allowed) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return {};
  return Object.fromEntries(
    allowed.filter((key) => Object.hasOwn(body, key)).map((key) => [key, body[key]]),
  );
}

export function assertObjectId(value, field = 'id') {
  if (!isObjectId(value)) {
    throw badRequest('Validation failed', { [field]: `Invalid ${field} id` });
  }
}
