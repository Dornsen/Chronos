import '../styles/calendar-settings.css';
import CalendarGeneralForm from '../components/CalendarGeneralForm';
import CalendarSharing from '../components/CalendarSharing';
import CalendarSidebar from '../components/CalendarSidebar';
import CalendarVisibility from '../components/CalendarVisibility';
import { HolidaysRegion, HolidaysUpcoming } from '../components/HolidaysSettings';
import { useAuth } from '../context/AuthContext';
import { useCalendarSettingsPage } from '../hooks/useCalendarSettingsPage';

// On wide screens the panel is already visible, so the button also puts the cursor in the email field
function scrollToSharing() {
  const section = document.getElementById('sharing');
  if (!section) return;
  section.scrollIntoView({ behavior: 'smooth', block: 'start' });
  section.querySelector('input[type="email"], input')?.focus({ preventScroll: true });
}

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
    invite,
    changeMemberRole,
    removeMember,
    leave,
    memberError,
    reload,
    reloadCalendars,
  } = useCalendarSettingsPage();
  const { user } = useAuth();

  const canShare = Boolean(calendar) && !calendar.isMain && !calendar.isHolidays;
  const isHolidays = Boolean(calendar?.isHolidays);

  // New region: the API changes the holidays and the calendar name, so both lists are reloaded
  async function regionChanged() {
    reload();
    await reloadCalendars();
  }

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
              <h1 className="calendar-settings__title">
                {/* The region is shown in the field below, so no "(UA)" here */}
                {isHolidays ? 'Holidays' : calendar.name}
              </h1>

              {isHolidays && (
                <span className="calendar-settings__badge">View only</span>
              )}

              {calendar.members?.length > 1 && !isHolidays && (
                <span className="calendar-settings__badge">
                  Shared ·
                  {' '}
                  {calendar.members.length}
                </span>
              )}

              {/* Only your own ordinary calendars can be shared (not Main / Holidays) */}
              {canShare && calendar.role === 'owner' && (
              <button
                className="button button--secondary calendar-settings__share"
                type="button"
                onClick={scrollToSharing}
              >
                Share
              </button>
              )}
            </header>

            {isHolidays ? (
              <HolidaysRegion onChanged={regionChanged} />
            ) : (
              <CalendarGeneralForm calendar={calendar} onUpdate={update} />
            )}

            <CalendarVisibility
              calendar={calendar}
              onToggleHidden={toggleHidden}
              onDelete={handleDelete}
              error={actionError}
            />
          </div>
        )}
      </main>

      {isHolidays && (
        <div className="calendar-settings__side">
          <HolidaysUpcoming
            key={`${calendar._id}-${user?.region}`}
            calendar={calendar}
            region={user?.region || 'UA'}
          />
        </div>
      )}

      {canShare && (
        <div className="calendar-settings__side">
          <CalendarSharing
            key={calendar._id}
            calendar={calendar}
            currentUserId={currentUserId}
            onChangeMyColor={setMyColor}
            onInvite={invite}
            onChangeRole={changeMemberRole}
            onRemoveMember={removeMember}
            onLeave={leave}
            error={memberError}
          />
        </div>
      )}
    </div>
  );
}
