import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";

import { AuthProvider, useAuth } from "./context/AuthContext";

import Login from "./pages/Login";
import Register from "./pages/Register";
import Home from "./pages/Home";
import Calendars from "./pages/Calendars";
import CalendarSettings from "./pages/CalendarSettings";
import EventCreate from "./pages/EventCreate";

import AppLayout from "./components/AppLayout";
import ProtectedRoute from "./components/ProtectedRoute";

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
        {/* хедер + пошук для всіх сторінок нижче */}
        <Route element={<AppLayout />}>
          <Route path="/" element={<Home />} />
          <Route path="/events/new" element={<EventCreate />} />
          <Route path="/calendars" element={<Calendars />} />
          <Route path="/calendars/:id" element={<CalendarSettings />} />
          {/* /week, /month, /year — календарні сітки, додасте тут */}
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
      </AuthProvider>
    </BrowserRouter>
  );
}