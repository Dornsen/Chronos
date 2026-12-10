import {
  createContext,
  useContext,
  useEffect,
  useState,
} from 'react';

import {
  loginUser,
  registerUser,
  getCurrentUser,
} from '../api/auth';
import {
  changeMyPassword,
  deleteMe,
  updateMe,
  updateMySettings,
} from '../api/users';
import { SESSION_EXPIRED_EVENT } from '../api/client';

const AuthContext = createContext(null);

const TOKEN_KEY = 'chronos_token';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(
    () => localStorage.getItem(TOKEN_KEY),
  );
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function restoreSession() {
      if (!token) {
        setLoading(false);
        return;
      }

      try {
        const data = await getCurrentUser(token);
        setUser(data.user);
      } catch {
        localStorage.removeItem(TOKEN_KEY);
        setToken(null);
        setUser(null);
      } finally {
        setLoading(false);
      }
    }

    restoreSession();
    // лише при першому завантаженні: токен з localStorage уже в стані
  }, []);

  // Mood tracker counts "today" in the user's time zone: keep it in sync with the browser.
  const userId = user?._id;
  const userTimezone = user?.timezone;
  useEffect(() => {
    if (!userId || !token) return;
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!timezone || timezone === userTimezone) return;
    updateMe(token, { timezone })
      .then((data) => setUser(data.user))
      .catch(() => {});
  }, [userId, userTimezone, token]);

  // Будь-який запит отримав 401 з токеном: виходимо, ProtectedRoute веде на /login
  useEffect(() => {
    function onExpired() {
      localStorage.removeItem(TOKEN_KEY);
      setToken(null);
      setUser(null);
    }
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, []);

  async function login(credentials) {
    const data = await loginUser(credentials);

    localStorage.setItem(TOKEN_KEY, data.token);
    setToken(data.token);
    setUser(data.user);

    return data.user;
  }

  async function register(userData) {
    const data = await registerUser(userData);

    // Email confirmation is on: no token until the link from the letter is opened.
    if (!data.token) return data;

    localStorage.setItem(TOKEN_KEY, data.token);
    setToken(data.token);
    setUser(data.user);

    return data;
  }

  async function updateProfile(body) {
    const data = await updateMe(token, body);

    setUser(data.user);

    return data.user;
  }

  // patch: any subset of user.settings.mood
  async function updateMoodSettings(patch) {
    const data = await updateMySettings(token, { mood: patch });
    setUser(data.user);
    return data.user;
  }

  function logout() {
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUser(null);
  }

  // The API issues a new token: every other session is signed out.
  async function changePassword(body) {
    const data = await changeMyPassword(token, body);
    localStorage.setItem(TOKEN_KEY, data.token);
    setToken(data.token);
    setUser(data.user);
    return data.user;
  }

  async function deleteAccount(password) {
    await deleteMe(token, password);
    logout();
  }

  return (
    <AuthContext.Provider
      // провайдер один, у корені; перерендер лише при зміні user / token / loading
      value={{
        user,
        token,
        loading,
        login,
        register,
        updateProfile,
        updateMoodSettings,
        changePassword,
        deleteAccount,
        logout,
        isAuthenticated: Boolean(user && token),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider');
  }

  return context;
}
