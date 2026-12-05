import { apiRequest, authHeaders } from "./client";

export function getCalendars(token) {
  return apiRequest("/api/calendars", { headers: authHeaders(token) });
}

export function getCalendar(token, id) {
  return apiRequest(`/api/calendars/${id}`, { headers: authHeaders(token) });
}

export function createCalendar(token, body) {
  return apiRequest("/api/calendars", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}


export function updateCalendar(token, id, body) {
  return apiRequest(`/api/calendars/${id}`, {
    method: "PATCH",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

export function updateMyCalendarSettings(token, id, body) {
  return apiRequest(`/api/calendars/${id}/me`, {
    method: "PATCH",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

export function deleteCalendar(token, id) {
  return apiRequest(`/api/calendars/${id}`, {
    method: "DELETE",
    headers: authHeaders(token),
  });
}

export function addCalendarMember(token, id, body) {
  return apiRequest(`/api/calendars/${id}/members`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

export function changeCalendarMemberRole(token, id, userId, role) {
  return apiRequest(`/api/calendars/${id}/members/${userId}`, {
    method: "PATCH",
    headers: authHeaders(token),
    body: JSON.stringify({ role }),
  });
}

export function removeCalendarMember(token, id, userId) {
  return apiRequest(`/api/calendars/${id}/members/${userId}`, {
    method: "DELETE",
    headers: authHeaders(token),
  });
}