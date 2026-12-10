# Chronos API

Reference for the Chronos REST API: every implemented endpoint with its request body, answer and errors.

- Base URL: `http://localhost:<PORT>/api` (the port is set in `api/.env`, see `api/.env.example`)
- Format: JSON (`Content-Type: application/json`), request body up to 100 kb
- Authorization: header `Authorization: Bearer <token>` (the token is returned by `register` and `login`)
- Dates: ISO 8601 in UTC (`2026-12-01T10:00:00.000Z`)
- Colors: HEX `#rrggbb`
- 🔒 marks routes that need the token

## Error format

```json
{ "error": "Validation failed", "details": { "password": "Password is required" } }
```

`details` comes with validation errors (`400`) and conflicts (`409`). Key = field, value = error text that can be shown under the form field.

| Code | When |
| --- | --- |
| 400 | Validation error, broken JSON, invalid id |
| 401 | No token, a wrong or expired token; wrong login or password |
| 403 | Not allowed to do this |
| 404 | Resource or route not found |
| 409 | Conflict (for example, the email or login is already taken) |
| 500 | Internal error |

## Calendar access rights

Every member of a calendar has a role:

| Role | Sees the calendar and its events | Creates, edits, deletes **any** event | Manages the calendar (settings, members, deletion) |
| --- | --- | --- | --- |
| `owner` | yes | yes | yes |
| `editor` | yes | yes | no |
| `viewer` | yes | no | no |

- Not a member, or the calendar does not exist: **404** `Calendar not found` (not 403, so that nobody learns the calendar exists).
- A member whose role is too low: **403**.
- Invalid id in the path: **400** `{ "details": { "calendar": "Invalid calendar id" } }`.
- The holidays calendar (`isHolidays: true`) is read-only, even for its owner: 403.
- The main calendar (`isMain: true`) cannot be deleted or hidden.

## Health

### GET /health
Checks that the API works and the database answers (`ping` with a 2 s timeout). Docker's healthcheck uses it too.

Answer `200`: `{ "status": "ok", "db": "up" }`. If the database is down: `503` `{ "status": "error", "db": "down" }`.

## Auth

> **Rate limit:** `POST /auth/login`, `POST /auth/register` and `POST /auth/resend-verification` together allow at most 10 requests a minute from one IP (set by `AUTH_RATE_LIMIT`). After that: `429 { "error": "Too many attempts, try again in a minute" }` until the minute ends; the `RateLimit` header tells when to retry. `GET /auth/me` and the link from the letter are not limited.

### POST /auth/register
Creates a user and two calendars at once: the main one, `My calendar` (`isMain: true`, cannot be deleted or hidden), and the holidays calendar of the user's country (`isHolidays: true`).

Body:

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| email | string | yes | valid email, unique, stored in lower case |
| login | string | yes | 3–30 characters: Latin letters, digits, `_`. Unique regardless of case, stored in lower case (`Hernan_Cortes` → `hernan_cortes`) |
| password | string | yes | at least 8 characters, at most 72 bytes |
| name | string | yes | 2–50 characters |
| region | string | no | ISO 3166-1 alpha-2 country code, `UA` by default. The country must be in the [Nager.Date list](https://date.nager.at/Country), otherwise `400` with `details.region` |

Answer `201` (**no token**: the email has to be confirmed first, see "Email confirmation"):
```json
{
  "user": { "_id": "...", "email": "a@b.com", "login": "hernan_cortes", "name": "Ann", "region": "UA", "emailVerified": false, "createdAt": "...", "updatedAt": "..." },
  "verificationRequired": true,
  "emailSent": true
}
```
After sign-up the client shows "We sent a letter to a@b.com, open the link" with a "Send again" button. `emailSent: false` means the account was created but the letter was not sent (mail is not configured on the server, or an SMTP error); "Send again" can be offered.

If the server runs with `EMAIL_VERIFICATION=off`, the answer has a token right away: `{ "user": {... "emailVerified": true}, "token": "<jwt>", "verificationRequired": false }`. The client should look at `verificationRequired` (or whether `token` is present) to work in both modes.

Errors:
- `400` validation: `details` per field (`login`, `email`, `password`, `name`, `region`);
- `409` taken: `details.email` and/or `details.login` (if both are taken, both keys come).

```json
{ "error": "Login is already taken", "details": { "login": "Login is already taken" } }
```

### POST /auth/login
Body: `{ "login": "hernan_cortes", "password": "..." }`

The `login` field accepts a **login or an email**: if the string contains `@`, the user is looked up by email, otherwise by login. Case and surrounding spaces do not matter.

The older form `{ "email": "a@b.com", "password": "..." }` works too.

Answer `200`: `{ "user": {...}, "token": "<jwt>" }`

Errors:
- `400` missing fields (`details.login`);
- `401` `Invalid login or password`: the same answer for a wrong password and for an unknown user;
- `403` `Email is not confirmed`: the password is right but the email is not confirmed. `details.email` holds a message with the address. The client shows it with a "Send the letter again" button (`POST /auth/resend-verification` with the same `login`).

> Users registered before logins existed have no `login` field in the user object. They sign in with their email.

### Email confirmation

A new account cannot sign in until the link from the letter is opened. Users registered before confirmation existed count as confirmed.

How it works:
1. `POST /auth/register` sends the letter "Confirm your email for Chronos" with a link `http://localhost:5000/api/auth/verify-email?token=...`. The link is valid for 24 hours.
2. The person opens the link in a browser. The API confirms the email and **redirects to the sign-in page of the frontend**:
   - `/login?verified=1`: confirmed, the user can sign in ("Email confirmed");
   - `/login?verified=0&reason=expired`: the link is too old ("The link has expired" and a "Send again" button);
   - `/login?verified=0&reason=invalid`: the link is wrong or was replaced by a newer letter.

   Opening the same link again after confirmation gives `verified=1` again.
3. Then a normal `POST /auth/login`.

Event invitations sent to this email before sign-up are attached to the account **after confirmation**, not at sign-up.

### GET /auth/verify-email?token=...
Opened from the letter; the client never calls it. Answer `302` to `<CLIENT_ORIGIN>/login?verified=...` (see above).

### POST /auth/resend-verification
Send the letter again. Body: `{ "login": "hernan_cortes" }` (login or email, as in `/auth/login`). The new letter replaces the old one: the previous link stops working.

Answer `200`: `{ "emailSent": true }`.

Errors:
- `400` empty field (`details.login`);
- `404` no such user;
- `409` the email is already confirmed;
- `429` a letter was sent less than a minute ago.

### GET /auth/me 🔒
The current user. Answer `200`: `{ "user": {...} }`. Errors: `401`.

## Users

### PATCH /users/me 🔒
Change your own profile. Any subset of the fields:

| Field | Type | Rules |
| --- | --- | --- |
| name | string | 2–50 characters |
| login | string | as at sign-up. Can be changed, not removed |
| region | string | country code, as at sign-up. **Switches the holidays calendar** (see below) |
| avatar | string \| null | picture URL, up to 500 characters. `null` removes the avatar |
| timezone | string | IANA time zone from the browser (`Intl.DateTimeFormat().resolvedOptions().timeZone`, e.g. `Europe/Kyiv`). The mood tracker needs it to know what "today" is and which day an event falls on. If not set: UTC |

`email` and the password are not changed here; such fields are ignored.

Answer `200`: `{ "user": {...} }`, the same object as in `/auth/me`.

Errors:
- `400` invalid fields (`details` per field) or nothing sent;
- `401` no token;
- `409` the login is taken (`details.login`).

When `region` changes, the holidays calendar switches to the new country: old holidays are removed, the calendar is renamed to e.g. `Holidays (DE)`, and the new country's holidays appear at once.

### PATCH /users/me/password 🔒
Change the password. Body: `{ "currentPassword": "...", "newPassword": "..." }` (the new one follows the sign-up rules: at least 8 characters, at most 72 bytes, not equal to the current one).

Answer `200`: `{ "user": {...}, "token": "<new jwt>" }`. **Keep the new token**: after a password change every older token (other devices and tabs) gets `401 Session expired, sign in again`.

Errors:
- `400` `details.currentPassword: "Wrong password"` (not `401`: the session is fine, no need to sign out) or `details.newPassword`;
- `429` more than 10 attempts a minute (shared limit with `/auth`).

### DELETE /users/me 🔒
Delete the account for good. Body: `{ "password": "..." }` to confirm.

What is deleted:
- the user (the email and login become free again);
- **calendars the user owns**: the main one, holidays and shared ones, with all their events and notes (other members lose them);
- the user's membership in other calendars and the user's notes there;
- invitations to the user's email;
- mood history and all the user's notes.

Events the user created in other people's calendars stay (`creator: null`).

Answer `204`. After that the token gets `401`.
Errors: `400` `details.password: "Wrong password"`, `429` too many attempts.

### PATCH /users/me/settings 🔒
Mood tracker settings. Body: `{ "mood": { ...any subset... } }`

| Field | Type | Default | Rules |
| --- | --- | --- | --- |
| enabled | boolean | `true` | main switch: `false` hides everything about mood, the history is kept |
| showOnMonth | boolean | `true` | mood marks in the month view |
| yearMap | boolean | `true` | year map |
| checkIn | boolean | `true` | the evening "how was today?" card (shown by the client) |
| checkInTime | string | `"21:00"` | `HH:mm`, local time |
| feelings | string[] | `calm, focused, tired, anxious, proud, grateful, social` | up to 20, each 1–20 characters; surrounding spaces and duplicates (case-insensitive) are removed |

The settings come in the user object (`/auth/me`, `PATCH` answers): `user.settings.mood`.

Answer `200`: `{ "user": {...} }`. Errors: `400` with `details["mood.<field>"]`, or nothing sent.

## Calendars

All routes need `Authorization: Bearer <token>`.

### Calendar object

Every calendar comes in this shape. The top-level `role`, `hidden` and `eventColor` are about **the current user**.

```json
{
  "_id": "6b098e3b1ec38eb836dbd584",
  "name": "Sport",
  "description": "",
  "color": "#3b82f6",
  "isMain": false,
  "isHolidays": false,
  "owner": "6b098e3b1ec38eb836dbd581",
  "members": [
    {
      "user": { "_id": "6b098e3b1ec38eb836dbd581", "name": "Ann", "login": "ann_lee", "email": "ann@example.com" },
      "role": "owner",
      "eventColor": null
    }
  ],
  "role": "owner",
  "hidden": false,
  "eventColor": null,
  "createdAt": "2026-11-27T14:05:47.993Z",
  "updatedAt": "2026-11-27T14:05:47.993Z"
}
```

| Field | Meaning |
| --- | --- |
| `color` | Calendar color, the same for all members. |
| `isMain` | The user's main calendar: cannot be deleted or hidden. |
| `isHolidays` | Holidays calendar: read-only events; cannot be deleted, renamed or given a description; can be hidden and recolored. |
| `owner` | Owner's id. |
| `members[].eventColor` | Color of the events this member creates (`null` = calendar color). |
| `role` | My role: `owner` / `editor` / `viewer`. |
| `hidden` | Whether the calendar is hidden **for me** (other members have their own value). |
| `eventColor` | My event color in this calendar (`null` = calendar color). |

Fields the client cannot change (`isMain`, `isHolidays`, `members`, `_id` and so on) are silently ignored in request bodies.

### GET /calendars
All calendars I am a member of, including hidden ones (`hidden: true`) and ones shared with me.
Order: main, holidays, then the rest by creation date.

Answer `200`: `{ "calendars": [<calendar>, ...] }`

### POST /calendars
Create a calendar. The creator becomes its `owner`.

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| name | string | yes | 1–100 characters (surrounding spaces are trimmed) |
| description | string | no | up to 500 characters |
| color | string | no | `#rrggbb`, `#3b82f6` by default |

Answer `201`: `{ "calendar": <calendar> }`. Errors: `400` validation.

### GET /calendars/:id
Answer `200`: `{ "calendar": <calendar> }`. Errors: `400` invalid id, `404` not found or I am not a member.

### PATCH /calendars/:id
Shared settings. `owner` only. Any subset of the fields.

Body: `{ "name"?, "description"?, "color"? }` (rules as in POST).

Answer `200`: `{ "calendar": <calendar> }`.
Errors:
- `400` none of the fields sent, or an invalid value;
- `403` not the owner; changing `name` or `description` of the holidays calendar;
- `404` not found or I am not a member.

### PATCH /calendars/:id/me
My personal settings for a calendar. Any role.

| Field | Type | Rules |
| --- | --- | --- |
| hidden | boolean | hide / show the calendar for me |
| eventColor | string \| null | `#rrggbb`; `null` resets it to the calendar color |

Answer `200`: `{ "calendar": <calendar> }`.
Errors: `400` none of the fields sent or an invalid value, `403` trying to hide the main calendar, `404` not found or I am not a member.

### DELETE /calendars/:id
Deletes the calendar **and all its events**. `owner` only.

Answer `204` without a body.
Errors: `403` not the owner, the main calendar or the holidays calendar; `404` not found or I am not a member.

## Holidays calendar

Every user has a calendar with `isHolidays: true` holding the national holidays of the country in `region` (data from [Nager.Date](https://date.nager.at)).

- Holidays come as **ordinary events** through `GET /events` and `GET /events/search`. There is no separate endpoint.
- Each holiday is an all-day event (`allDay: true`) of category `reminder`:
  - `name`: the name in the local language, e.g. `Великдень`;
  - `description`: the English name (`Easter Sunday`), empty if it equals `name`;
  - `creator: null`, `canEdit: false`.
- National holidays only: regional ones are not included.
- The current and next year are filled in at sign-up. Other years (within ±10 years from now) are loaded on the first `GET /events` for that period.
- If the holidays service is down, everything else keeps working: the holidays appear later, on following requests.
- The calendar is read-only. It can be hidden (`PATCH /calendars/:id/me`) and recolored (`PATCH /calendars/:id`). It cannot be deleted, renamed or shared.
- The country is changed with `PATCH /users/me` and a new `region`.

## Calendar members (sharing)

All routes need `Authorization: Bearer <token>`. The member list comes in the `members` field of the calendar object (see above); there is no separate GET.

- Only your own ordinary calendars can be shared. The main calendar (`isMain`) and the holidays calendar (`isHolidays`) cannot: `403`.
- There is one `owner`, the creator. The role cannot be handed over; only `editor` and `viewer` can be given.
- New rights work at once, no need to sign in again.
- In the path, `:userId` can be `me`, meaning the current user.

### POST /calendars/:id/members
Add a member. `owner` only.

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| email | string | yes | email of a **registered** user, case does not matter |
| role | string | no | `editor` or `viewer`, `viewer` by default |

Answer `201`: `{ "calendar": <calendar>, "emailSent": true }`; the new member is already in `members`. They get a letter "a calendar was shared with you". `emailSent: false` means the letter was not sent (mail not configured or an SMTP error), but the member is added anyway.

Errors:
- `400` invalid email or role (`details.email`, `details.role`);
- `403` I am not the owner; the main or holidays calendar;
- `404` `Calendar not found`: no such calendar or I am not a member;
- `404` `User not found` with `details.email`: no such user;
- `409` with `details.email`: already a member (including the owner).

### PATCH /calendars/:id/members/:userId
Change a member's role. `owner` only. Body: `{ "role": "editor" }` (`editor` or `viewer`).

Answer `200`: `{ "calendar": <calendar> }`.

Errors:
- `400` invalid `userId` or role;
- `403` I am not the owner; trying to change the owner's role;
- `404` calendar not found, or this user is not a member.

### DELETE /calendars/:id/members/:userId
One route for two cases:

| Who calls | `:userId` | What happens | Answer |
| --- | --- | --- | --- |
| `owner` | another member's id | the member is removed | `200` `{ "calendar": <calendar> }` |
| any member except `owner` | `me` or own id | **leave the calendar** | `204` without a body |

Events created by the member who left stay in the calendar. Their color becomes the calendar color unless the event has its own `color`.

Errors:
- `403` a non-owner removes someone else; the owner tries to leave (the calendar can only be deleted);
- `404` calendar not found or I am not a member; the user being removed is not a member.

## Events

All routes need `Authorization: Bearer <token>`.

### Dates and time zones (important)

There are two kinds of dates.

**1. Timed event** (`allDay: false`). Send ISO 8601 **with a time zone**: `"2026-12-05T10:00:00+02:00"` or `"2026-12-05T08:00:00Z"`. A date without a zone (`"2026-12-05T10:00:00"`) gives 400.
The server stores and returns UTC (`"2026-12-05T08:00:00.000Z"`). Show it with `new Date(event.start)`: the browser converts it to the user's time zone. The same meeting is at 10:00 for a member in Kyiv and at 12:00 in Tbilisi.

**2. All-day event** (`allDay: true`). Send **only the date**: `"start": "2026-12-05"`, `"end": "2026-12-07"` (the last day is included). It is a "floating" date: 5 December for everyone, in any time zone.
The server returns `start: "2026-12-05T00:00:00.000Z"`, `end: "2026-12-07T23:59:59.999Z"`. Show it by its date **without converting to local time**: `event.start.slice(0, 10)`.

### Categories

| category | end, if not sent | Special fields |
| --- | --- | --- |
| `arrangement` | start + 60 minutes | `location` (up to 200 characters) |
| `reminder` | always = start (a sent end is ignored) | — |
| `task` | = start (the deadline) | `done` (boolean, `false` by default) |

Fields of another category are not saved (for example, `location` of a task).

### Event object

```json
{
  "_id": "6b09a1c21ec38eb836dbd5a0",
  "calendar": "6b098e3b1ec38eb836dbd584",
  "category": "arrangement",
  "name": "Standup",
  "description": "",
  "start": "2026-12-05T08:00:00.000Z",
  "end": "2026-12-05T09:00:00.000Z",
  "allDay": false,
  "location": "Office",
  "creator": { "_id": "6b098e3b1ec38eb836dbd581", "name": "Ann" },
  "invitees": [],
  "color": "#3b82f6",
  "customColor": null,
  "reminderMinutes": 30,
  "canEdit": true,
  "canMarkDone": false,
  "myInvitation": null,
  "createdAt": "2026-11-27T15:00:00.000Z",
  "updatedAt": "2026-11-27T15:00:00.000Z"
}
```

| Field | Meaning |
| --- | --- |
| `color` | **The final color to draw with**; draw only with it. The first one set wins: the event's own color → the creator's personal `eventColor` in this calendar → the calendar color. |
| `customColor` | The event's own color, or `null` if it has none. The edit form needs it to show that a separate color is chosen and to offer "reset". |
| `reminderMinutes` | How many minutes before `start` to send an email reminder, or `null` (no reminder). See "Email reminders". |
| `canEdit` | Whether the current user may change and delete the event (role `editor`/`owner`, not the holidays calendar). |
| `canMarkDone` | Whether the current user may mark the task done (`task`, any role including `viewer`). |
| `creator` | Who created it; `null` if the user was deleted, and for holidays. |
| `invitees` | People invited by email: `[{ "email", "user": id or null, "status": "pending" \| "accepted" \| "declined" }]`. `user: null` until the person signs up. |
| `myInvitation` | `{ "status": "pending" }` if **I** am invited to this event, otherwise `null`. Use it to show "Accept" / "Decline". |

### GET /events
Events of a period for the week / month / year screens. Returns events that **overlap** the period (`start < to` and `end >= from`), sorted by `start`.

| Query | Required | Meaning |
| --- | --- | --- |
| from | yes | Start of the period, ISO with a time zone. |
| to | yes | End of the period (exclusive), ISO with a time zone. After `from`, at most 400 days later. |
| calendars | no | `id1,id2`. Without it: all my calendars **except hidden ones**, plus events of other calendars I am invited to (except declined). With it: only these calendars, no invitations. |
| categories | no | `task,reminder`, from `arrangement`, `reminder`, `task`. |

Example: `GET /api/events?from=2026-12-01T00:00:00%2B02:00&to=2027-01-01T00:00:00%2B02:00`
(`+` must be encoded as `%2B` in the query; `encodeURIComponent` does it).

Answer `200`: `{ "events": [<event>, ...] }` (at most 2000).
Errors: `400` invalid `from`/`to`/`categories`/`calendars`, `404` `calendars` contains someone else's or a missing calendar.

### GET /events/search
Search for the search bar: a substring of `name` or `description`, case-insensitive (`gym` finds "Gym day").

| Query | Required | Meaning |
| --- | --- | --- |
| q | yes | Text, 1–100 characters. |
| calendars | no | As in `GET /events`. Without it: all mine except hidden ones. |
| categories | no | As in `GET /events`. |

Answer `200`: `{ "events": [<event>, ...] }` (at most 50, by `start`).

### POST /events
Create an event. Needs role `editor` or `owner` in the calendar.

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| calendar | string | yes | calendar id |
| category | string | yes | `arrangement` / `reminder` / `task` |
| name | string | yes | up to 150 characters |
| start | string | yes | see "Dates and time zones" |
| end | string | no | not earlier than `start` |
| allDay | boolean | no | `false` by default |
| description | string | no | up to 2000 characters |
| location | string | no | `arrangement` only |
| done | boolean | no | `task` only |
| color | string \| null | no | the event's own color, HEX `#rrggbb`. Wins over the calendar color and `eventColor` |
| reminderMinutes | number \| null | no | email reminder: `0`, `5`, `10`, `15`, `30`, `60`, `120`, `1440` minutes before the start, `null` (none) by default |

Answer `201`: `{ "event": <event> }`.
Errors: `400` validation, `403` role `viewer` or the holidays calendar, `404` calendar not found or I am not a member.

### GET /events/:id
Answer `200`: `{ "event": <event> }`. Errors: `400` invalid id, `404` not found or I am not a member of its calendar.

### PATCH /events/:id
Any subset of the POST fields.

- `editor` / `owner`: any field of **any** event in the calendar.
- `viewer`: only `{ "done": true/false }` and only for a `task`.
- Moving to another calendar (`calendar`): needs role `editor` or higher in **both** calendars.
- A new `start` without `end`: the duration is kept (the event just moves).
- Changing `allDay`: a new `start` in the matching format must be sent too.
- `{ "color": "#22c55e" }` sets the event's own color (all members see it), `{ "color": null }` resets it. Role `editor` or higher, like other fields.
- `{ "reminderMinutes": 60 }` changes the reminder time, `{ "reminderMinutes": null }` turns it off. Role `editor` or higher.

Answer `200`: `{ "event": <event> }`.
Errors: `400` validation or nothing to update, `403` not enough rights, `404` event or target calendar not found.

### DELETE /events/:id
Role `editor` or `owner`. Answer `204`.
Errors: `403` role `viewer` or the holidays calendar, `404` not found or I am not a member.

## Email reminders

`reminderMinutes` is set in `POST /events` / `PATCH /events/:id`. Allowed values: `0` (at the start), `5`, `10`, `15`, `30`, `60`, `120`, `1440` (a day before) or `null` (no reminder). Any other value, including the string `"30"`, gives `400` with `details.reminderMinutes`.

How it works:
- Once a minute the server looks for events whose `start − reminderMinutes` has come and sends a letter: "\"Standup\" starts in 30 minutes", the time (in UTC), place, calendar and a link to `/events/:id`. It can be up to a minute late.
- To whom: **all members of the calendar** (any role, the creator included) and **invitees who accepted**. `pending` and `declined` invitees get nothing. Everyone gets one letter.
- Each reminder is sent **once**. If the event is moved (`start`) or `reminderMinutes` changes, the reminder is scheduled again for the new time. Editing other fields (name, color…) does not send it again.
- If the reminder time has already passed (the event was created 10 minutes before its start with a "1 hour before" reminder, or the server was off), the letter goes at once, but only while the event has not started yet (5 minutes of tolerance). No reminders for past events.
- `allDay`: counted from 00:00 UTC of the event day ("60 minutes before" = 23:00 UTC the day before). The letter says "\"Trip\" is on Saturday 5 December 2026 (all day)".
- `task`: counted from the deadline (`start`); the letter says "is due in …".
- The reminder belongs to the event, not to one person: everyone with role `editor` or higher sees and changes it. The holidays calendar has no reminders (it is read-only).
- Without SMTP settings letters are not sent, only written to the server log.

## Event invitations

**Any email** can be invited, even if the person has no account yet. The email gets a letter with the name, time (in UTC), place and a link:
- for a registered user, to `/events/:id`;
- for an unregistered one, to `/register`. The invitation waits as `pending`, and after sign-up with this email the event appears for the person at once.

What an invitee can do (they are not a member of the calendar):
- see the event in `GET /events`, `GET /events/search`, `GET /events/:id` (`canEdit: false`, `canMarkDone: false`);
- answer with `PATCH /events/:id/invitation`; the answer can be changed;
- they cannot change or delete the event or invite others (`403`), and do not see the calendar itself.

A declined event disappears from the lists but stays reachable with `GET /events/:id`, so the person can change their mind.

### POST /events/:id/invitees
Invite. Role `editor` or `owner`. Body: `{ "email": "friend@example.com" }` (case does not matter).

Answer `201`: `{ "event": <event>, "emailSent": true }`. `emailSent: false` means the invitation is saved but the letter was not sent (mail not configured on the server, or an SMTP error).

Errors:
- `400` invalid email (`details.email`) or already 50 invitees;
- `403` role `viewer` / an invitee / the holidays calendar;
- `404` event not found;
- `409` the email is already invited, or it belongs to a calendar member who sees the event anyway (`details.email`).

### DELETE /events/:id/invitees/:email
Withdraw an invitation. Role `editor` or `owner`. Put the email in the path with `encodeURIComponent`.

Answer `200`: `{ "event": <event> }`. The person loses access to the event at once.

Errors: `403` not allowed, `404` event not found or this email is not invited.

### PATCH /events/:id/invitation
Answer to an invitation, called by **the invitee**. Body: `{ "status": "accepted" }` or `{ "status": "declined" }`.

Answer `200`: `{ "event": <event> }` with the new `myInvitation.status`.

Errors: `400` status is not `accepted` / `declined` (`details.status`), `404` no such event or I am not invited to it.

## Mood tracker 🔒

Once a day: a mood `level` from 1 to 5 (the client draws the words and picture) and optional feelings from the user's own list. Seen **only by the user**.

- `date` is the user's **local calendar day**, a string `YYYY-MM-DD` (not a moment in time).
- If `settings.mood.enabled = false`, every `/mood/*` route answers `403 { "error": "mood_disabled" }`, **except** `GET /mood/export` and `DELETE /mood`. Turning the tracker off does not delete data.

### GET /mood?from=2026-10-26&to=2026-12-06
Entries of a period (both dates included, at most 400 days). One request per 6 weeks for the month grid, one per year for the year view.

Answer `200`: `{ "entries": [{ "date": "2026-11-02", "level": 4, "feelings": ["calm"] }, ...] }` in ascending date order.
Errors: `400` `details.from` / `details.to`.

### PUT /mood/:date
Save a day. Body: `{ "level": 4, "feelings": ["calm", "proud"] }` (`feelings` is optional). Saving again **overwrites** the entry (missing `feelings` = empty).

Answer `200`: `{ "entry": { "date", "level", "feelings" } }`.

Errors (`400`, in `details`):
- `level` is not an integer 1–5 (the string `"3"` is an error too);
- `feelings` not from the user's list, or more than 10;
- `date` is invalid or **in the future** ("today" in the user's time zone; if `timezone` is not set, any day that has already begun somewhere is allowed).

### DELETE /mood/:date
Delete a day's entry ("skip today"). Answer `204`.

### GET /mood/stats?month=2026-11 · ?year=2026
Computed on the fly.

```json
{
  "period": "2026-11",
  "logged": 15,
  "days": 16,
  "average": 3.4,
  "distribution": { "1": 0, "2": 1, "3": 5, "4": 7, "5": 2 },
  "byCalendar": [
    { "calendar": "<id>", "name": "Sport", "delta": 0.9, "days": 6 },
    { "calendar": "<id>", "name": "Study", "delta": -0.6, "days": 7 }
  ],
  "streak": 23
}
```

| Field | Meaning |
| --- | --- |
| `logged` | how many days of the period have an entry |
| `days` | how many days of the period have already come (for the current month, up to today) |
| `average` | average `level`, to 0.1; `null` if there are no entries |
| `distribution` | how many days have each level |
| `byCalendar` | for each of my calendars (except holidays): the average on days with an event of this calendar **minus** the average on the other logged days. Only if both groups have ≥ 3 days. Sorted by `delta` descending: the first is "lighter with", the last is "heavier with". `days` = logged days with events |
| `streak` | days in a row with an entry up to today (or up to yesterday if today is not logged yet) |
| `bestMonth` | only for `?year=`: `{ "month": "2026-11", "average": 4.1 }`, the month with the best average (≥ 5 entries), or `null` |

The day of an event is counted in the user's time zone (an event at 23:30 UTC is already the next day in Kyiv); all-day events by their own date.

Errors: `400` no `month`/`year` or a wrong format.

### GET /mood/export
Works even when the tracker is off. Downloaded as the file `chronos-mood-YYYY-MM-DD.json`:

```json
{
  "exportedAt": "2026-12-07T12:00:00.000Z",
  "timezone": "Europe/Kyiv",
  "feelings": ["calm", "..."],
  "entries": [{ "date": "2026-11-02", "level": 4, "feelings": ["calm"] }],
  "dayNotes": [{ "date": "2026-11-02", "text": "Good run", "createdAt": "...", "updatedAt": "..." }]
}
```

### DELETE /mood
Delete **the whole** mood history (day notes stay). Works even when the tracker is off. Answer `204`.

## Notes 🔒

Private notes for a day, an event or a calendar. Only the author sees them (there are no shared notes yet). They work independently of the mood tracker.

Note object:
```json
{
  "_id": "...", "author": "<my id>", "target": "event",
  "event": "<event id>", "calendar": "<calendar id>",
  "text": "Bring slides", "createdAt": "...", "updatedAt": "..."
}
```
- `target: "day"` → has `date` (`YYYY-MM-DD`);
- `target: "event"` → has `event` and `calendar` (the event's calendar);
- `target: "calendar"` → has `calendar`.

### GET /notes
Exactly one of the variants, otherwise `400`:

| Query | Answer |
| --- | --- |
| `from=2026-11-01&to=2026-11-30` | `{ "notes": [...] }`: my notes for the days of the period **and** for events on those days, by date. Event notes have a `date` too: the event's day in my time zone (or `from` if the event started earlier) |
| the same + `&fields=date` | `{ "dates": ["2026-11-11", "2026-11-12"] }`: only the days that have notes (the corner marks in the month grid) |
| `event=<id>` | `{ "notes": [...] }`: my notes for the event |
| `calendar=<id>` | `{ "notes": [...] }`: my notes for the calendar |

`event` / `calendar` need access (a member of the calendar, any role), otherwise `404`. The period is at most 400 days.

### POST /notes
Body: `{ "target": "day", "date": "2026-11-11", "text": "..." }`, or `{ "target": "event", "event": "<id>", "text": "..." }`, or `{ "target": "calendar", "calendar": "<id>", "text": "..." }`.

`text`: 1–2000 characters (surrounding spaces are trimmed). Any member of the calendar, `viewer` included, can write a note for an event or calendar. An event invitee who is not a member cannot.

Answer `201`: `{ "note": {...} }`.
Errors: `400` (`details.target` / `text` / `date` / `event` / `calendar`), `404` no such event or calendar, or no access.

### PATCH /notes/:id
Author only. Body: `{ "text": "..." }` (only the text changes). Answer `200`: `{ "note": {...} }`. Errors: `400`, `404` (no such note **of mine**).

### DELETE /notes/:id
Author only. Answer `204`. Errors: `404`.

### When notes are deleted automatically
- an event is deleted → its notes;
- a calendar is deleted → notes for it and for its events;
- a member leaves or is removed from a calendar → **their** notes for the calendar and its events;
- an event is moved to another calendar → the notes move with it; notes of people who are not members of the new calendar are deleted;
- the region changes → notes for the old holidays are deleted with them.

## Live updates 🔒

### GET /live?token=...
Server-Sent Events: the connection stays open. The token goes in the query because the browser's `EventSource` cannot send headers. No token or a bad one: `401`.

After any successful `POST` / `PATCH` / `DELETE` on `/calendars...` or `/events...` every open tab receives:

```
event: changed
data: {"scope":"events"}
```

`scope` is `events` or `calendars`. The message carries no data: the client reloads what it shows and sees only what it has access to. Every 25 s the server sends a `: ping` comment so that proxies do not close the connection. After a break the browser reconnects by itself in 3 s (`retry: 3000`).
