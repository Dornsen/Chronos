import "../styles/home.css";
import { useAuth } from "../context/AuthContext";


export default function Home() {
  const { user, logout } = useAuth();

  return (
    <main className="home">
      <section className="home__profile">
        <h1>Welcome, {user?.name}!</h1>

        <p>Email: {user?.email}</p>
        <p>Region: {user?.region}</p>

        <button type="button" onClick={logout}>
          Logout
        </button>
      </section>
    </main>
  );
}