import { Outlet } from "react-router-dom";

import AppHeader from "./AppHeader";
import SearchOverlay from "./SearchOverlay";
import { useEventSearch } from "../hooks/useEventSearch";

export default function AppLayout() {
  const search = useEventSearch();

  return (
    <div className="app">
      <AppHeader
        query={search.query}
        onQueryChange={(value) => {
          search.setQuery(value);
          search.openSearch();
        }}
        onSearchFocus={search.openSearch}
      />

      <Outlet />

      {search.isOpen && <SearchOverlay search={search} />}
    </div>
  );
}