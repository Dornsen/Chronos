import { useEffect, useState } from "react";

import { searchEvents } from "../api/events";
import { useAuth } from "../context/AuthContext";
import { buildSearchParams } from "../utils/eventPayload";
import { useCalendars } from "./useCalendars";
import { useTransitionNavigate } from "./useTransitionNavigate";

const DEBOUNCE_MS = 250;

const TEXT_FIELDS = ["INPUT", "TEXTAREA", "SELECT"];

export function useEventSearch() {
  const { token } = useAuth();
  const navigate = useTransitionNavigate();
  const { calendars } = useCalendars();

  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [calendar, setCalendar] = useState(""); 
  const [results, setResults] = useState([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const trimmed = query.trim();

  function openSearch() {
    setIsOpen(true);
  }

  function closeSearch() {
    setIsOpen(false);
    setQuery("");
    setCategory("");
    setCalendar("");
  }


  useEffect(() => {
    if (!trimmed) {
      setResults([]);
      setError("");
      setLoading(false);
      return undefined;
    }

    let cancelled = false;
    setLoading(true);

    const timer = setTimeout(async () => {
      try {
        const data = await searchEvents(
          token,
          buildSearchParams({
            q: trimmed,
            categories: category ? [category] : [],
            calendars: calendar ? [calendar] : [],
          })
        );

        if (cancelled) return;
        setResults(data.events);
        setActiveIndex(0);
        setError("");
      } catch (err) {
        if (cancelled) return;
        setResults([]);
        setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, DEBOUNCE_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [token, trimmed, category, calendar]);


  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === "Escape" && isOpen) {
        closeSearch();
        return;
      }

      const typing =
        TEXT_FIELDS.includes(e.target.tagName) || e.target.isContentEditable;

      if (e.key === "/" && !isOpen && !typing) {
        e.preventDefault();
        setIsOpen(true);
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isOpen]);

  const activeEvent = results[activeIndex] ?? null;

  function calendarName(calendarId) {
    return calendars.find((c) => c._id === calendarId)?.name ?? "";
  }

  function open(event) {
    navigate(`/events/${event._id}`);
    closeSearch();
  }

  function edit(event) {
    navigate(`/events/${event._id}/edit`);
    closeSearch();
  }


  function handleKeyDown(e) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter" && activeEvent && e.target.tagName === "INPUT") {
      e.preventDefault();
      open(activeEvent);
    }
  }

  return {
    isOpen,
    openSearch,
    closeSearch,
    query,
    setQuery,
    category,
    setCategory,
    calendar,
    setCalendar,
    calendars,
    results,
    activeIndex,
    setActiveIndex,
    activeEvent,
    loading,
    error,
    hasQuery: trimmed !== "",
    calendarName,
    open,
    edit,
    handleKeyDown,
  };
}