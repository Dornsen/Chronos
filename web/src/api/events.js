import { apiRequest, authHeaders } from './client';

function toQuery(params = {}) {
  const query = new URLSearchParams();

  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      query.set(key, value);
    }
  }

  const text = query.toString();
  return text ? `?${text}` : '';
}

export function getEvents(token, params) {
  return apiRequest(`/api/events${toQuery(params)}`, {
    headers: authHeaders(token),
  });
}

export function searchEvents(token, params) {
  return apiRequest(`/api/events/search${toQuery(params)}`, {
    headers: authHeaders(token),
  });
}

export function getEvent(token, id) {
  return apiRequest(`/api/events/${id}`, { headers: authHeaders(token) });
}

export function createEvent(token, body) {
  return apiRequest('/api/events', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

export function updateEvent(token, id, body) {
  return apiRequest(`/api/events/${id}`, {
    method: 'PATCH',
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

export function deleteEvent(token, id) {
  return apiRequest(`/api/events/${id}`, {
    method: 'DELETE',
    headers: authHeaders(token),
  });
}

export function respondToInvitation(token, id, status) {
  return apiRequest(`/api/events/${id}/invitation`, {
    method: 'PATCH',
    headers: authHeaders(token),
    body: JSON.stringify({ status }),
  });
}

export function inviteToEvent(token, id, email) {
  return apiRequest(`/api/events/${id}/invitees`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({ email }),
  });
}

export function revokeInvitation(token, id, email) {
  return apiRequest(`/api/events/${id}/invitees/${encodeURIComponent(email)}`, {
    method: 'DELETE',
    headers: authHeaders(token),
  });
}
