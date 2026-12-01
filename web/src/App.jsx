import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";

import { AuthProvider, useAuth } from "./context/AuthContext";

import Login from "./pages/Login";
import Register from "./pages/Register";
import Calendars from "./pages/Calendars";
import CalendarSettings from "./pages/CalendarSettings";
import EventCreate from "./pages/EventCreate";
import CalendarCreate from "./components/CalendarCreate";
import CalendarsHome from "./pages/calendar/CalendarsHome";
import CalendarPage from "./pages/calendar/CalendarPage";
import LastCalendar from "./pages/calendar/LastCalendar";
import EventRedirect from "./pages/calendar/EventRedirect";

import AppLayout from "./components/AppLayout";
import ProtectedRoute from "./components/ProtectedRoute";
import TransitionCommit from "./components/TransitionCommit";
import PageTransitions from "./components/PageTransitions";

function AppRoutes() {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return <p>Loading...</p>;
  }

  return (
    <Routes>
      <Route
        path="/login"
        element={
          isAuthenticated
            ? <Navigate to="/" replace />
            : <Login />
        }
      />

      <Route
        path="/register"
        element={
          isAuthenticated
            ? <Navigate to="/" replace />
            : <Register />
        }
      />

      <Route element={<ProtectedRoute />}>
        {/* календарні сторінки: папки + тиждень / місяць / рік (свій хедер) */}
        <Route path="/" element={<CalendarsHome />} />
        <Route path="/calendar/:calendarId" element={<Navigate to="month" replace />} />
        <Route path="/calendar/:calendarId/:view" element={<CalendarPage />} />
        <Route path="/week" element={<LastCalendar view="week" />} />
        <Route path="/month" element={<LastCalendar view="month" />} />
        <Route path="/year" element={<LastCalendar view="year" />} />
        <Route path="/events/:id" element={<EventRedirect />} />
        <Route path="/events/:id/edit" element={<EventRedirect edit />} />

        {/* хедер + пошук для всіх сторінок нижче */}
        <Route element={<AppLayout />}>
          <Route path="/events/new" element={<EventCreate />} />
          <Route path="/calendars" element={<Calendars />} />
          <Route path="/calendars/new" element={<CalendarCreate />} />
          <Route path="/calendars/:id" element={<CalendarSettings />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
        <TransitionCommit />
        <PageTransitions />
      </AuthProvider>
    </BrowserRouter>
  );
}
