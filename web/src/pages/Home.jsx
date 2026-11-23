
import { useAuth } from "../context/AuthContext";

export default function Home() {
  const { user, logout } = useAuth();

  return (
    <main>
      <h1>Chronos</h1>

      <h2>Welcome, {user?.name}!</h2>

      <p>Email: {user?.email}</p>
      <p>Region: {user?.region}</p>

      <button onClick={logout}>
        Logout
      </button>
    </main>
  );
}
