import { Outlet } from "react-router-dom";

import AppHeader from "./AppHeader";
import Grain from "./Grain";

export default function AppLayout() {
  return (
    <div className="app app--form">
      <Grain />
      <AppHeader />
      <Outlet />
    </div>
  );
}
