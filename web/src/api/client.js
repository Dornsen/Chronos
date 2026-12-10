const API_URL = import.meta.env.VITE_API_URL;

// Event for AuthContext: the token is no longer valid (expired, password changed, account deleted)
export const SESSION_EXPIRED_EVENT = 'chronos:session-expired';

export function authHeaders(token) {
  return { Authorization: `Bearer ${token}` };
}

export async function apiRequest(endpoint, options = {}) {
  const url = `${API_URL}${endpoint}`;

  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const method = options.method || 'GET';
    // Diagnostics go to the console only; the user sees a clean error text
    console.warn(`API ${response.status} ${method} ${url}`, data);

    // 401 on a request with a token means the session is over: sign out (a sign-in with a wrong password never gets here)
    const hasToken = Boolean(options.headers?.Authorization);
    if (response.status === 401 && hasToken) {
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    }

    const error = new Error(data.error || 'Something went wrong');
    error.details = data.details || {};
    error.status = response.status;

    throw error;
  }

  return data;
}
