import '../styles/search.css';
import HighlightedText from './HighlightedText';
import { EVENT_CATEGORIES, EVENT_CATEGORY_LABELS } from '../utils/constants';
import { formatShortDate, formatTimeRange, isPast } from '../utils/dates';

const TYPE_OPTIONS = [
  { value: '', label: 'All' },
  ...EVENT_CATEGORIES.map((value) => ({
    value,
    label: EVENT_CATEGORY_LABELS[value],
  })),
];

// Search over the page. `search` is the result of useEventSearch().
export default function SearchOverlay({ search }) {
  const {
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
    hasQuery,
    calendarName,
    open,
    edit,
    closeSearch,
    handleKeyDown,
  } = search;

  return (
    // a click on the backdrop closes search (from the keyboard: Esc)
    <div
      className="search-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closeSearch();
      }}
    >
      {/* Esc and arrows are handled on the whole dialog */}
      <div
        className="search"
        role="dialog"
        aria-modal="true"
        aria-label="Search events"
        onKeyDown={handleKeyDown}
      >
        <header className="search__header">
          <input
            className="search__input"
            type="search"
            placeholder="Search events"
            aria-label="Search events"
            autoComplete="off"
            maxLength={100}
            // search opens to type right away
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />

          <button className="search__close" type="button" onClick={closeSearch}>
            Esc to close
          </button>
        </header>

        <div className="search__filters">
          <div className="search__filter" role="group" aria-label="Type">
            <span className="search__filter-label">Type</span>

            {TYPE_OPTIONS.map((option) => (
              <button
                className="search__chip"
                type="button"
                key={option.value || 'all'}
                data-category={option.value || undefined}
                aria-pressed={category === option.value}
                onClick={() => setCategory(option.value)}
              >
                {/* the type mark (●, ◆, ■) is drawn in CSS via data-category */}
                {option.label}
              </button>
            ))}
          </div>

          <div className="search__filter">
            <label className="search__filter-label" htmlFor="search-calendar">
              Calendar
            </label>
            <select
              className="search__select"
              id="search-calendar"
              value={calendar}
              onChange={(e) => setCalendar(e.target.value)}
            >
              <option value="">All</option>
              {calendars.map((item) => (
                <option key={item._id} value={item._id}>
                  {item.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="search__body">
          <section className="search__list" aria-label="Results">
            {error && (
              <p className="search__error" role="alert">
                {error}
              </p>
            )}

            {loading && <p className="search__status">Searching…</p>}

            {hasQuery && !loading && !error && (
              <p className="search__count">
                {results.length}
                {' '}
                results
              </p>
            )}

            <ul className="search__results">
              {results.map((event, index) => (
                <li className="result" key={event._id}>
                  <button
                    className="result__button"
                    type="button"
                    aria-current={index === activeIndex}
                    onClick={() => {
                      // phones have no details panel, so a tap opens the event right away
                      if (window.matchMedia('(max-width: 720px)').matches) open(event);
                      else setActiveIndex(index);
                    }}
                    onDoubleClick={() => open(event)}
                  >
                    <span className="result__date">
                      <span className="result__day">
                        {formatShortDate(event)}
                      </span>
                      {isPast(event) && (
                        <span className="result__past">Past</span>
                      )}
                    </span>

                    <span className="result__main">
                      <span className="result__title">
                        <span
                          className="result__icon"
                          data-category={event.category}
                          aria-hidden="true"
                        />
                        <span className="result__name">
                          <HighlightedText text={event.name} query={query} />
                        </span>
                      </span>

                      <span className="result__calendar">
                        {calendarName(event.calendar)}
                        {' '}
                        calendar
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>

            {hasQuery && !loading && !error && results.length === 0 && (
              <p className="search__empty">Nothing found</p>
            )}
          </section>

          <aside className="search__detail" aria-label="Selected event">
            {activeEvent && (
              <article className="detail">
                <p className="detail__when">
                  {formatShortDate(activeEvent)}
                  {' '}
                  ·
                  {' '}
                  {formatTimeRange(activeEvent)}
                </p>

                <h2 className="detail__name">{activeEvent.name}</h2>

                <p className="detail__meta">
                  <span
                    className="detail__icon"
                    data-category={activeEvent.category}
                    aria-hidden="true"
                  />
                  {EVENT_CATEGORY_LABELS[activeEvent.category]}
                  {' '}
                  ·
                  {' '}
                  {calendarName(activeEvent.calendar)}
                </p>

                {activeEvent.description && (
                  <p className="detail__description">
                    {activeEvent.description}
                  </p>
                )}

                {activeEvent.location && (
                  <p className="detail__location">{activeEvent.location}</p>
                )}

                <div className="detail__actions">
                  <button
                    className="button"
                    type="button"
                    onClick={() => open(activeEvent)}
                  >
                    Open
                  </button>

                  {activeEvent.canEdit && (
                    <button
                      className="button button--secondary"
                      type="button"
                      onClick={() => edit(activeEvent)}
                    >
                      Edit
                    </button>
                  )}
                </div>
              </article>
            )}
          </aside>
        </div>

        <footer className="search__footer">
          <span>↑ ↓ move</span>
          <span>Enter open</span>
          <span>Esc close</span>
        </footer>
      </div>
    </div>
  );
}
