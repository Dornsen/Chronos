# Chronos

A shared calendar for planning time: personal and team calendars with roles,
events of three kinds (arrangements, reminders, tasks), national holidays,
invitations and reminders by email, and a private mood tracker with notes.

- **Frontend** (`web/`): React + Vite, served by nginx in Docker.
- **Backend** (`api/`): Node.js 22, Express 5, MongoDB 7 with Mongoose.
- **API reference**: [`api_docs.MD`](api_docs.MD) — every endpoint with its body, answer and errors.

[Screenshots](#screenshots) · [Features](#features) · [Requirements](#requirements) ·
[Quick start](#quick-start) · [Frontend](#frontend) · [Backend](#backend) · [Team](#team)

## Screenshots

<p align="center">
  <img src="docs/screenshots/home.jpg" alt="Home: calendars as folders" width="49%">
  <img src="docs/screenshots/month.jpg" alt="Month view with all calendars together" width="49%">
</p>
<p align="center">
  <img src="docs/screenshots/week.jpg" alt="Week view with the event preview" width="49%">
  <img src="docs/screenshots/year.jpg" alt="Year view" width="49%">
</p>
<p align="center">
  <img src="docs/screenshots/quick-create.jpg" alt="Quick create right in the month grid" width="49%">
  <img src="docs/screenshots/preview.jpg" alt="Event preview" width="49%">
</p>
<p align="center">
  <img src="docs/screenshots/new-event.jpg" alt="Full event form with invitations" width="49%">
  <img src="docs/screenshots/sharing.jpg" alt="Calendar settings and sharing with roles" width="49%">
</p>
<p align="center">
  <img src="docs/screenshots/search.jpg" alt="Search overlay" width="49%">
  <img src="docs/screenshots/day.jpg" alt="Day page: mood and notes" width="49%">
</p>
<p align="center">
  <img src="docs/screenshots/year-mood.jpg" alt="Mood tracker: the year as a map of ensō rings" width="49%">
  <img src="docs/screenshots/landing.jpg" alt="Landing page" width="49%">
</p>

Every calendar can have its own theme (Charcoal & Ultraviolet, Paper & Cobalt, Mint & Lilac):

<p align="center">
  <img src="docs/screenshots/theme-work.jpg" alt="Work calendar in Charcoal & Ultraviolet" width="32%">
  <img src="docs/screenshots/theme-uni.jpg" alt="University calendar in Paper & Cobalt" width="32%">
  <img src="docs/screenshots/theme-sport.jpg" alt="Sport calendar in Mint & Lilac" width="32%">
</p>

And it works on a phone:

<p align="center">
  <img src="docs/screenshots/mobile-home.jpg" alt="Home on a phone" width="30%">
  <img src="docs/screenshots/mobile-month.jpg" alt="Month on a phone" width="30%">
  <img src="docs/screenshots/mobile-day.jpg" alt="Day on a phone" width="30%">
</p>

## Features

- **Calendars as folders.** The home screen shows every calendar as a folder with its next events;
  the first folder, *All*, puts all calendars on one grid. The last opened calendar is remembered.
- **Week, month and year views** with keyboard paging, a "today" jump and filters by event type.
  Overlapping events in the week view are laid out side by side.
- **Three kinds of events**: arrangements, reminders and tasks (tasks can be ticked off).
- **Three ways to create an event**: click a day or a time slot (quick create), the full form at
  `/events/new`, or press <kbd>N</kbd> anywhere.
- **Sharing with roles**: invite people to a calendar as editors or viewers, invite anyone to a
  single event by email, accept or decline invitations.
- **National holidays** of the user's country in a separate read-only calendar.
- **Search** over all events (<kbd>/</kbd>), with keyboard navigation through the results.
- **Email reminders** 5 minutes to 1 day before an event.
- **Mood tracker and notes**: one mood a day, notes for a day, an event or a calendar, and a year
  map of moods with simple statistics. Private, can be turned off.
- **Live updates**: when someone changes a shared calendar, open tabs update by themselves.
- **Account**: profile, country, password change, account deletion.
- **Six themes**, per calendar or for the whole app; follows the system light / dark theme by default.
- **Responsive** from a 360 px phone to a 1920 px+ monitor.

## Requirements

- [Docker](https://docs.docker.com/get-docker/) with Docker Compose v2 — enough to run everything.
- For development without Docker: Node.js 22+ and npm (MongoDB can still run in Docker).
- A modern browser: Chrome, Edge, Firefox or Safari (last two versions).

Everything else is installed by `npm` / Docker from `package.json`:

| Part | Main dependencies |
| --- | --- |
| `web/` | React 19, React Router 7, Vite 6, date-fns, react-datepicker |
| `api/` | Express 5, Mongoose 9, jsonwebtoken, bcryptjs, nodemailer, helmet |

## Quick start

```bash
git clone https://github.com/Dornsen/Chronos.git
cd Chronos
cp api/.env.example api/.env      # optional: fill in SMTP_* to send real letters
docker compose up --build
```

| Service | Address |
| --- | --- |
| Frontend | http://localhost:5173 |
| API | http://localhost:5000/api (health check: `/api/health`, also pings the database) |
| MongoDB | `127.0.0.1:27017`, reachable only from this machine |

Without `api/.env` the app still starts: letters are not sent but printed to the API log
(`docker compose logs api`), including the email confirmation link.

## Configuration (`api/.env`)

In Docker, `MONGO_URI`, `PORT` and `CLIENT_ORIGIN` are set by `docker-compose.yml`;
everything else comes from `api/.env`.

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `5000` | API port |
| `MONGO_URI` | `mongodb://localhost:27017/chronos` | MongoDB connection string |
| `CLIENT_ORIGIN` | `http://localhost:5173` | Frontend address: allowed by CORS, used in links inside letters |
| `JWT_SECRET` | dev-only value | Secret for signing tokens. **Required** when `NODE_ENV=production` |
| `JWT_EXPIRES_IN` | `7d` | Token lifetime |
| `NAGER_BASE_URL` | `https://date.nager.at/api/v3` | Public holidays API (free, no key) |
| `HOLIDAYS_TIMEOUT_MS` | `5000` | Timeout of a holidays API request |
| `SMTP_HOST` | empty | SMTP server. Empty: letters are only logged |
| `SMTP_PORT` | `587` | `465` (TLS) or `587` (STARTTLS) |
| `SMTP_SECURE` | by port | `true` for 465, `false` for 587 |
| `SMTP_USER`, `SMTP_PASS` | empty | SMTP login. For Gmail: an [app password](https://myaccount.google.com/apppasswords) |
| `MAIL_FROM` | `Chronos <no-reply@chronos.local>` | Sender of the letters |
| `EMAIL_VERIFICATION` | `on` | `off`: new accounts can sign in without confirming the email |
| `API_PUBLIC_URL` | `http://localhost:5000` | How the browser reaches the API: the confirmation link points here |
| `AUTH_RATE_LIMIT` | `10` | Sign-in / sign-up / resend requests a minute from one IP; `0` = no limit |

The frontend has one setting, `VITE_API_URL` (default `http://localhost:5000`). Vite builds it
into the bundle, so in Docker it is a build argument: `VITE_API_URL=... docker compose up --build`.

## Development without Docker

```bash
docker compose up -d mongo         # or any local MongoDB

cd api
cp .env.example .env
npm install
npm run dev                        # restarts on changes

cd ../web
cp .env.example .env
npm install
npm run dev                        # http://localhost:5173
```

## Tests and code style

```bash
docker compose up -d mongo
cd api
npm test        # ~280 tests: every endpoint, roles, dates, letters, reminders, mood
```

- Tests use the same MongoDB but a separate database, `chronos_test`, and wipe it between tests
  (they refuse to run against a database whose name does not end with `_test`).
- No real network: the holidays API and SMTP are replaced with small fake servers.
  Letters land in an in-memory outbox that tests read.
- The code follows the [Airbnb JavaScript](https://github.com/airbnb/javascript) style guide.

## Frontend

React single-page app built with Vite. In Docker the built files are served by nginx
(`web/Dockerfile`, `web/nginx.conf`); in development `npm run dev` serves them with hot reload.

### Structure

```
web/src/
  main.jsx, App.jsx  entry point and all routes
  api/               fetch client (adds the token, turns API errors into field messages)
                     and one module per API area: auth, calendars, events, users, mood, notes
  context/           AuthContext: token, current user, sign in / out
  pages/             one component per screen (calendar/, day/, settings, forms...)
  components/        pieces of screens: month/week/year grids, popovers, forms, mood ring...
  hooks/             screen and form logic: useCalendar, useEvents, useEventForm, useLive...
  lib/, utils/       dates, event layout, local storage, validation, highlighting
  styles/, theme/    design tokens (CSS variables), the six themes, one stylesheet per screen
```

Components only draw; data loading, form state and validation live in hooks, so a screen file
reads as markup.

### Screens

| Route | Screen |
| --- | --- |
| `/` | Landing page for guests, calendar folders after sign-in |
| `/login`, `/register` | Sign in (login or email) and sign up |
| `/calendar/:id/:view` | A calendar (or `all`) in `week`, `month` or `year` view; `?date=YYYY-MM-DD` |
| `/day/:date` | One day: its events, mood and notes |
| `/events/new` | Full event form (also takes `?calendar=&date=&start=` from quick create) |
| `/calendars/new`, `/calendars/:id` | New calendar; calendar settings, sharing, holidays |
| `/settings`, `/settings/mood` | Account and mood tracker settings |
| `/shortcuts` | Keyboard shortcuts |

### How it works

- **Data.** Each view asks the API only for the period it shows (`GET /events?from&to`).
  Times come in UTC and are shown in the browser's time zone; all-day events stay on their date.
- **Live updates.** One Server-Sent Events connection per tab (`GET /api/live`). After any change
  to calendars or events the API sends `changed`, and the open views reload their data
  (several changes in a row cause one reload). Data is also refreshed when the tab gets focus.
- **Themes.** Colors, type and spacing are CSS variables in `styles/tokens.css`;
  a theme is `data-theme` on `<html>`. Graphite & Blush (dark) and Paper & Cobalt (light) follow the
  system by default; a calendar can have its own theme, kept in `localStorage`.
- **Design.** The *Focus* style: a grainy background, sharp current week and softly blurred other
  weeks, big type. The brand mark is an ensō, a zen circle; the same ring is the mood scale.
- **Responsive.** Layouts change step by step between 1100 and 640 px. On a phone the month becomes a
  compact grid with dots plus the day's agenda, panels become full-screen sheets, and a floating
  "+" button creates events.
- **Accessibility.** Everything works from the keyboard, popovers close with <kbd>Esc</kbd>, grid
  cells and events have spoken labels, form errors are attached to their fields. Animations are
  turned off with the system "reduce motion" setting or a toggle in the profile menu.

### Keyboard shortcuts

Work when the focus is not in a text field.

| Keys | Action |
| --- | --- |
| <kbd>N</kbd> | New event |
| <kbd>/</kbd> | Search events |
| <kbd>Esc</kbd> | Close a popover or search |
| <kbd>←</kbd> / <kbd>K</kbd>, <kbd>→</kbd> / <kbd>J</kbd> | Previous / next week, month or year |
| <kbd>T</kbd> | Jump to today |
| <kbd>W</kbd>, <kbd>M</kbd>, <kbd>Y</kbd> | Week, month, year view |
| <kbd>↑</kbd> <kbd>↓</kbd>, <kbd>Enter</kbd> | Move through search results, open one |

## Backend

### Structure

```
api/src/
  server.js        connects to MongoDB, starts HTTP and the reminder worker
  app.js           Express: security headers, CORS, JSON, routes, error handler
  config/          environment variables and constants
  routes/          URL -> controller (+ auth and rate limit middleware)
  controllers/     thin: read the request, call a service, send the answer
  services/        all the logic: access rules, events, holidays, letters, mood...
  models/          Mongoose schemas: User, Calendar, Event, MoodEntry, Note, HolidayCache
  middleware/      JWT check, rate limit, one place that turns errors into JSON
  utils/           dates, validation, error helpers
api/test/          node:test suites, one per area
```

Docker starts the services in order — MongoDB, then the API once the database answers, then the
frontend once `/api/health` is OK. On `docker compose stop` the API finishes open requests and the
current reminder pass before it exits.

A request goes `route → controller → service → model`. Services never see `req`/`res`;
they throw `HttpError(status, message, details)`, and the error middleware answers with
`{ "error": "...", "details": { "field": "..." } }`. The same format is used for every error.

### How it works

#### Accounts

- Sign-up takes email, login, name, password and a country. The password is stored as a
  bcrypt hash. Two calendars are created at once: the main one and the holidays one.
- The email must be confirmed: the letter holds a one-time link (24 h); only its SHA-256 hash
  is stored. Until then sign-in answers `403`.
- Sign-in accepts a login or an email and returns a JWT. A wrong password and an unknown user
  get the same answer, so nobody can probe which accounts exist.
- Sign-in, sign-up and "resend the letter" are limited per IP (`429`).
- Changing the password signs out every other session: tokens issued before the change are rejected.
- Deleting the account (confirmed with the password) removes the user's calendars with their
  events, their membership elsewhere, invitations, mood history and notes.

#### Calendars, roles and rights

Every calendar has members with a role: `owner` (one per calendar), `editor`, `viewer`.

| Action | owner | editor | viewer |
| --- | --- | --- | --- |
| See the calendar and its events | ✓ | ✓ | ✓ |
| Create, edit, delete any event | ✓ | ✓ | |
| Mark a task as done | ✓ | ✓ | ✓ |
| Rename, recolor, delete the calendar, manage members | ✓ | | |

- A user who is not a member gets `404`, as if the calendar did not exist; a member without
  enough rights gets `403`.
- The main calendar cannot be deleted or hidden; the holidays calendar is read-only.
- Sharing: the owner adds people by email (they get a letter), changes roles, removes them;
  anyone but the owner can leave.
- Each member has personal settings for a shared calendar: hide it, and their own color
  for the events they create.

#### Events, dates and time zones

- Three categories: `arrangement` (with an end, 60 minutes by default), `reminder` (a moment),
  `task` (a deadline that can be marked done).
- A timed event is a moment in time, stored in UTC; the client sends ISO dates with a zone,
  and every member sees it in their own time zone.
- An all-day event is a "floating" date (`2026-12-05`): the same day for everyone.
- The grid asks for a period and gets every event that overlaps it, so long events
  that started earlier are included. Search is a case-insensitive substring of name and description.

#### Holidays

- Taken from the free [Nager.Date](https://date.nager.at) API for the user's country,
  national holidays only, stored as all-day events in the holidays calendar.
- Loaded lazily: when a period is shown, missing years are fetched (at most ±10 years from now).
- Answers are cached in MongoDB for 30 days. If the API is down, the old cache is used, the
  request still succeeds, and the API is not called again for 10 minutes.
- Changing the country in the profile replaces the holidays with the new country's.

#### Invitations and letters

- An editor can invite anyone to an event by email. A registered user sees the event at once
  and can accept or decline; an unknown address gets a sign-up link, and the invitation waits
  until an account with that email is created and confirmed.
- Letters go through SMTP (nodemailer). A failed letter never fails the request: the answer
  says `emailSent: false`. User text is HTML-escaped in every letter.
- **Reminders**: an event can have `reminderMinutes` (0, 5, 10, 15, 30, 60, 120, 1440).
  A worker checks once a minute and emails the calendar members and accepted invitees.
  Each reminder is sent once (claimed atomically, safe with several API instances);
  moving the event schedules it again.

#### Mood tracker and notes

- Once a day the user saves a mood level 1–5 and optional feelings from their own list.
  A day is stored as a local date (`YYYY-MM-DD`) in the user's time zone, not as a moment.
- Statistics are computed on the fly: average, distribution, streak, best month, and for every
  calendar how the mood on days with its events differs from other days.
- Notes can be attached to a day, an event or a calendar. Mood and notes are private: every
  query is filtered by the user from the token. Notes disappear together with their event or
  calendar, or when the author leaves the calendar.
- The tracker can be turned off in settings (data is kept), exported as JSON, or erased.

## Team

| | Role |
| --- | --- |
| zmatvieiev | Team Lead, Backend Developer, DevOps |
| nnakonechna | UI/UX Designer, Frontend Developer, Project Manager |
| vladiukova | Frontend Developer (logic), Tester |
