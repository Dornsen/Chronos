import { apiRequest } from "./client";
import { toOffsetISO } from "../lib/dates";

const TOKEN_KEY = "chronos_token";

function authed(endpoint, options = {}) {
  const token = localStorage.getItem(TOKEN_KEY);
  return apiRequest(endpoint, {
    ...options,
    headers: {
      ...options.headers,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
}

export async function fetchCalendars() {
  const data = await authed("/api/calendars");
  return data.calendars;
}

export function updateMyCalendarSettings(id, settings) {
  return authed(`/api/calendars/${id}/me`, {
    method: "PATCH",
    body: JSON.stringify(settings),
  });
}

// to is exclusive
export async function fetchEvents({ from, to, calendarIds }) {
  if (calendarIds && calendarIds.length === 0) return [];
  const query = new URLSearchParams({ from: toOffsetISO(from), to: toOffsetISO(to) });
  if (calendarIds) query.set("calendars", calendarIds.join(","));
  const data = await authed(`/api/events?${query}`);
  return data.events;
}

export async function createEvent(body) {
  const data = await authed("/api/events", { method: "POST", body: JSON.stringify(body) });
  return data.event;
}

export async function updateEvent(id, body) {
  const data = await authed(`/api/events/${id}`, { method: "PATCH", body: JSON.stringify(body) });
  return data.event;
}

export function deleteEvent(id) {
  return authed(`/api/events/${id}`, { method: "DELETE" });
}
