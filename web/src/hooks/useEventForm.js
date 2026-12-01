import { useEffect, useMemo } from "react";
import { useSearchParams } from "react-router-dom";

import { createEvent } from "../api/events";
import { useAuth } from "../context/AuthContext";
import { validateEvent } from "../utils/formValidation";
import { buildEventPayload } from "../utils/eventPayload";
import { useCalendars } from "./useCalendars";
import { useForm } from "./useForm";
import { useTransitionNavigate } from "./useTransitionNavigate";


export function useEventForm() {
  const { token } = useAuth();
  const navigate = useTransitionNavigate();
  const [params] = useSearchParams();
  const { calendars, loading: calendarsLoading, error: calendarsError } =
    useCalendars();

  
  const writableCalendars = useMemo(
    () =>
      calendars.filter(
        (c) => !c.isHolidays && (c.role === "owner" || c.role === "editor")
      ),
    [calendars]
  );

  const form = useForm({
    initialValues: initialFromParams(params),
    validate: validateEvent,
    onSubmit: async (values) => {
      await createEvent(token, buildEventPayload(values));
      navigate("/");
    },
  });

  const { values, setValue, setValues } = form;


  useEffect(() => {
    if (!values.calendar && writableCalendars.length > 0) {
      const main = writableCalendars.find((c) => c.isMain);
      setValue("calendar", (main ?? writableCalendars[0])._id);
    }
  }, [writableCalendars, values.calendar]); 

  function handleAllDayChange(e) {
    setValues((prev) => ({
      ...prev,
      allDay: e.target.checked,
      start: "",
      end: "",
    }));
  }

  return {
    ...form,
    handleAllDayChange,
    writableCalendars,
    calendarsLoading,
    calendarsError,
  };
}

// Prefill from QuickCreate "More options":
// ?calendar&category&name&date=YYYY-MM-DD&allDay&start=HH:mm&end=HH:mm
function initialFromParams(params) {
  const date = params.get("date") || "";
  const allDay = params.get("allDay") === "true";
  const start = params.get("start");
  const end = params.get("end");
  const category = params.get("category");
  return {
    calendar: params.get("calendar") || "",
    category: ["arrangement", "reminder", "task"].includes(category) ? category : "arrangement",
    name: params.get("name") || "",
    description: "",
    allDay,
    start: date ? (allDay ? date : `${date}T${start || "09:00"}`) : "",
    end: date && !allDay && end ? `${date}T${end}` : "",
    location: "",
  };
}
