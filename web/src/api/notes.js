import { apiRequest, authHeaders } from './client';

// Private notes on a day, an event or a calendar.
// params: { from, to } | { from, to, fields: "date" } | { event } | { calendar }
export function getNotes(token, params) {
  const query = new URLSearchParams(params).toString();
  return apiRequest(`/api/notes?${query}`, { headers: authHeaders(token) });
}

export function createNote(token, body) {
  return apiRequest('/api/notes', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

export function updateNote(token, id, text) {
  return apiRequest(`/api/notes/${id}`, {
    method: 'PATCH',
    headers: authHeaders(token),
    body: JSON.stringify({ text }),
  });
}

export function deleteNote(token, id) {
  return apiRequest(`/api/notes/${id}`, { method: 'DELETE', headers: authHeaders(token) });
}
