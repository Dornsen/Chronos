export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export const badRequest = (message, details) => new HttpError(400, message, details);
export const unauthorized = (message = 'Authentication required') => new HttpError(401, message);
export const forbidden = (message = 'Forbidden', details = undefined) => new HttpError(403, message, details);
export const notFound = (message = 'Not found', details = undefined) => new HttpError(404, message, details);
export const conflict = (message, details) => new HttpError(409, message, details);
export const tooManyRequests = (message = 'Too many requests', details = undefined) => (
  new HttpError(429, message, details)
);
