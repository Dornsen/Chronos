import DatePicker, { registerLocale } from "react-datepicker";
import { enGB } from "date-fns/locale";
import "react-datepicker/dist/react-datepicker.css";

registerLocale("en-GB", enGB);

const pad = (n) => String(n).padStart(2, "0");

function parseValue(value, allDay) {
  if (!value) return null;
  const date = new Date(allDay ? `${value}T00:00` : value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatValue(date, allDay) {
  if (!date) return "";
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  return allDay ? day : `${day}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default function DateTimeField({ id, name, value, onChange, allDay }) {
  return (
    <DatePicker
      id={id}
      name={name}
      className="field__input"
      wrapperClassName="date-field"
      selected={parseValue(value, allDay)}
      onChange={(date) =>
        onChange({ target: { name, value: formatValue(date, allDay), type: "text" } })
      }
      showTimeSelect={!allDay}
      timeFormat="HH:mm"
      timeIntervals={15}
      timeCaption="Time"
      dateFormat={allDay ? "dd/MM/yyyy" : "dd/MM/yyyy HH:mm"}
      placeholderText={allDay ? "dd/mm/yyyy" : "dd/mm/yyyy hh:mm"}
      locale="en-GB"
      autoComplete="off"
    />
  );
}