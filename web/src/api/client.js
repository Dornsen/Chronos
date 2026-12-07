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
    // Діагностика тільки в консоль, користувач бачить чистий текст помилки
    console.warn(`API ${response.status} ${method} ${url}`, data);

    const error = new Error(data.error || "Something went wrong");
    error.details = data.details || {};
    error.status = response.status;

    throw error;
  }

  return data;
}