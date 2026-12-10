import '../styles/calendar-settings.css';
import CalendarGeneralForm from '../components/CalendarGeneralForm';
import CalendarSharing from '../components/CalendarSharing';
import CalendarSidebar from '../components/CalendarSidebar';
import CalendarVisibility from '../components/CalendarVisibility';
import { HolidaysRegion, HolidaysUpcoming } from '../components/HolidaysSettings';
import { useAuth } from '../context/AuthContext';
import { useCalendarSettingsPage } from '../hooks/useCalendarSettingsPage';

function scrollToSharing() {
  document.getElementById('sharing')?.scrollIntoView({ behavior: 'smooth' });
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

  // Новий регіон: API міняє свята і назву календаря — оновлюємо обидва списки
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
                {/* Регіон видно в полі нижче, тому без "(UA)" */}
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

              {/* Шерити можна лише свої звичайні календарі (не Main / Holidays) */}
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
