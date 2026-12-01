import "../styles/calendar-settings.css";
import CalendarGeneralForm from "../components/CalendarGeneralForm";
import CalendarSharing from "../components/CalendarSharing";
import CalendarSidebar from "../components/CalendarSidebar";
import CalendarVisibility from "../components/CalendarVisibility";
import { useCalendarSettingsPage } from "../hooks/useCalendarSettingsPage";

export default function CalendarSettings() {
  const {
    activeId,
    currentUserId,
    calendars,
    calendarsLoading,
    calendarsError,
    createAndOpen,
    calendar,
    loading,
    error,
    update,
    toggleHidden,
    setMyColor,
    handleDelete,
    actionError,
  } = useCalendarSettingsPage();

  return (
    <div className="calendar-settings">
      <CalendarSidebar
        calendars={calendars}
        activeId={activeId}
        loading={calendarsLoading}
        error={calendarsError}
        onCreate={createAndOpen}
      />

      <main className="calendar-settings__main">
        {loading && <p>Loading...</p>}

        {error && (
          <p className="calendar-settings__error" role="alert">
            {error}
          </p>
        )}

        {calendar && (
          <div key={calendar._id}>
            <header className="calendar-settings__header">
              <h1 className="calendar-settings__title">{calendar.name}</h1>

              {calendar.members?.length > 1 && (
                <span className="calendar-settings__badge">
                  Shared · {calendar.members.length}
                </span>
              )}
            </header>

            <CalendarGeneralForm calendar={calendar} onUpdate={update} />

            <CalendarVisibility
              calendar={calendar}
              onToggleHidden={toggleHidden}
              onDelete={handleDelete}
              error={actionError}
            />
          </div>
        )}
      </main>

      <div className="calendar-settings__side">
        {calendar && (
          <CalendarSharing
            key={calendar._id}
            calendar={calendar}
            currentUserId={currentUserId}
            onChangeMyColor={setMyColor}
          />
        )}
      </div>
    </div>
  );
}