import { apiRequest, authHeaders } from './client';

export function updateMe(token, body) {
  return apiRequest('/api/users/me', {
    method: 'PATCH',
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}
// body: { mood: { enabled, showOnMonth, yearMap, checkIn, checkInTime, feelings } }
export function updateMySettings(token, body) {
  return apiRequest('/api/users/me/settings', {
    method: 'PATCH',
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

// body: { currentPassword, newPassword } → { user, token } (old tokens stop working)
export function changeMyPassword(token, body) {
  return apiRequest('/api/users/me/password', {
    method: 'PATCH',
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

// Deletes the account for good; answers 204.
export function deleteMe(token, password) {
  return apiRequest('/api/users/me', {
    method: 'DELETE',
    headers: authHeaders(token),
    body: JSON.stringify({ password }),
  });
}
