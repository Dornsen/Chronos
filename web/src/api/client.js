const API_URL = import.meta.env.VITE_API_URL;

export function authHeaders(token) {
  return { Authorization: `Bearer ${token}` };
}

export async function apiRequest(endpoint, options = {}) {
  const url = `${API_URL}${endpoint}`;

  const response = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const method = options.method || "GET";
    // Для діагностики: показуємо, який саме запит повернув помилку
    const message = data.error || "Something went wrong";
    const error = new Error(`${message} (${response.status} ${method} ${url})`);
    error.details = data.details || {};
    error.status = response.status;

    throw error;
  }

  return data;
}