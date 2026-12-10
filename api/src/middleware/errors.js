import mongoose from 'mongoose';
import { HttpError } from '../utils/errors.js';

export function notFoundHandler(req, res) {
  res.status(404).json({ error: 'Not found' });
}

function toResponse(err) {
  if (err instanceof HttpError) {
    return { status: err.status, body: { error: err.message, details: err.details } };
  }

  if (err instanceof mongoose.Error.ValidationError) {
    const details = Object.fromEntries(
      Object.entries(err.errors).map(([field, e]) => [field, e.message]),
    );
    return { status: 400, body: { error: 'Validation failed', details } };
  }

  if (err instanceof mongoose.Error.CastError) {
    return { status: 400, body: { error: `Invalid value for "${err.path}"` } };
  }

  // Unique index violation (e.g. two registrations racing for the same login).
  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern ?? {})[0] ?? 'field';
    const message = `${field} already exists`;
    return { status: 409, body: { error: message, details: { [field]: message } } };
  }

  // Malformed JSON body and other body-parser errors.
  if (err.type === 'entity.parse.failed') {
    return { status: 400, body: { error: 'Malformed JSON body' } };
  }
  if (err.status && err.status < 500) {
    return { status: err.status, body: { error: err.message } };
  }

  return null;
}

// Express recognises an error handler only by its 4 arguments, so next stays in the signature
export function errorHandler(err, req, res, next) {
  const mapped = toResponse(err);
  if (mapped) {
    res.status(mapped.status).json(mapped.body);
    return;
  }
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
}
