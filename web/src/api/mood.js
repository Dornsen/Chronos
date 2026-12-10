import { apiRequest, authHeaders } from './client';

// Mood entries and stats. Dates are local days "YYYY-MM-DD".

export function getMood(token, from, to) {
  return apiRequest(`/api/mood?from=${from}&to=${to}`, { headers: authHeaders(token) });
}

export function saveMood(token, date, body) {
  return apiRequest(`/api/mood/${date}`, {
    method: 'PUT',
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

export function deleteMood(token, date) {
  return apiRequest(`/api/mood/${date}`, { method: 'DELETE', headers: authHeaders(token) });
}

// period: { month: "2026-11" } or { year: 2026 }
export function getMoodStats(token, period) {
  const query = period.month ? `month=${period.month}` : `year=${period.year}`;
  return apiRequest(`/api/mood/stats?${query}`, { headers: authHeaders(token) });
}

export function exportMood(token) {
  return apiRequest('/api/mood/export', { headers: authHeaders(token) });
}

export function deleteMoodHistory(token) {
  return apiRequest('/api/mood', { method: 'DELETE', headers: authHeaders(token) });
}
