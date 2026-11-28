import { useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";

import { createEvent } from "../api/events";
import { useAuth } from "../context/AuthContext";
import { validateEvent } from "../utils/formValidation";
import { buildEventPayload } from "../utils/eventPayload";
import { useCalendars } from "./useCalendars";
import { useForm } from "./useForm";


export function useEventForm() {
  const { token } = useAuth();
  const navigate = useNavigate();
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
    initialValues: {
      calendar: "",
      category: "arrangement",
      name: "",
      description: "",
      allDay: false,
      start: "",
      end: "",
      location: "",
    },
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