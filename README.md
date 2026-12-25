# SSO 2.0

> A study project for CSE8603 Web Application Development. It is not an official Satbayev University service, and all data is fictional.

A web attendance journal for teachers and students.

**Live site:** [sso2.onrender.com](https://sso2.onrender.com). On the free plan the service goes to sleep when nobody visits it, so the first load may take about a minute.

## Goal

**Problem.** A roll call takes up class time, a paper list is easy to lose, and students cannot see whether they were marked present.

**Solution.** The teacher opens a QR code on the lesson page and shows it to the group. Students scan it with their phones and confirm their attendance. The mark is saved to PostgreSQL right away.

**Result.** The teacher gets a ready group journal and can correct it by hand, and students can see their schedule and attendance history.

## Features

- **Teachers** see their schedule and courses, create, edit and delete lessons, open and close the QR code, and view and correct marks in the journal.
- **Students** register, join a course by code, and see their schedule and attendance history. The **«Отсканировать QR»** (Scan QR) button opens the phone camera or gallery and finds the code in the photo.
- A QR code can be opened only on the day of the lesson (Almaty time) and is valid for five minutes. Only students of the course can check in. PostgreSQL allows one mark per student per lesson.

The interface is in Russian. Button names below are given as they appear on screen, with a translation.

## Tech stack and structure

React, Vite and CSS for the interface. Node.js and Express for the REST API. PostgreSQL and `pg` for parameterized SQL queries. `bcrypt` hashes passwords, JWT confirms the login, and `qrcode` draws a QR code from a link.

| Folder or file | Contents |
|---|---|
| `client/src/main.jsx` | Schedule, lesson cards and dashboards |
| `client/src/Auth.jsx` | Login and registration |
| `client/src/Dialogs.jsx` | Dialog window, lesson form and course join form |
| `client/src/Attendance.jsx` | QR code, group journal and attendance confirmation |
| `client/src/QrScanner.jsx` | Finding a QR code in a photo |
| `server/index.js`, `server/app.js` | Server start. Route setup and serving the build |
| `server/routes/` | API addresses: method, path, required role and controller |
| `server/middleware/` | Token and role checks, shared error handler |
| `server/controllers/` | Data validation, application rules and status codes |
| `server/db/` | PostgreSQL connection and all SQL queries |
| `db/schema.sql`, `db/seed.sql` | Tables, relations and demo data |
| `db/setup.js` | Loads the tables and demo data into an empty database on Render |
| `render.yaml` | Deployment settings for Render |
| `test/api.test.js` | Automated API tests |
| `postman/` | Postman request collection |

### Why this stack

- **React and Vite.** The interface is made of repeating parts: lesson cards, dialogs and forms. React updates them when the data changes, while Vite builds the project quickly and proxies API requests during development.
- **Express.** Routes and middleware are enough for a small REST API, and the server and client are written in the same language.
- **PostgreSQL.** Users, courses, lessons and marks are related to each other. Foreign keys and constraints make it impossible to save a mark for a lesson that does not exist or to mark a student twice.
- **`pg` without an ORM.** Queries are fully visible, and values are passed separately through `$1, $2`, which protects against SQL injection.
- **JWT.** The server checks the token signature and does not store sessions. A token is valid for 8 hours.
- **CORS is not needed.** During development Vite proxies `/api` to Express, and the built interface is served by Express itself. For the browser it is a single address.

### Table relations

```mermaid
erDiagram
  users ||--o{ courses : "teaches"
  users ||--o{ enrollments : "is enrolled"
  courses ||--o{ enrollments : "includes"
  courses ||--o{ lessons : "consists of"
  lessons ||--o{ attendance : "contains"
  users ||--o{ attendance : "is marked"
```

## Setup and run

You need Node.js 22, npm and a running PostgreSQL server. Run the commands from the project root. The connection example below is for a local PostgreSQL server accessed through a socket. To connect over TCP, put your own URL in `.env`.

```bash
npm ci
createdb campus_attendance
psql -d campus_attendance -v ON_ERROR_STOP=1 -f db/schema.sql -f db/seed.sql
cp .env.example .env
```

Fill in `.env`. An example `DATABASE_URL` for PostgreSQL with a socket in `/tmp` is `postgresql:///campus_attendance?host=%2Ftmp`. Generate a value for `JWT_SECRET` with `openssl rand -hex 32`. Set `PORT` to `3001`.

For development, open two terminals.

```bash
npm run api
```

```bash
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). Vite proxies `/api` to Express.

To show the built version, run `npm run build`, then `npm start`, and open [http://localhost:3001](http://localhost:3001). Express serves both the interface and the API.

The login screen has the buttons **«Преподаватель»** (Teacher) and **«Студент»** (Student). The demo logins are `teacher@campus.test` and `student@campus.test`, and the shared password is `CampusDemo2026!`. A new student account can use the course code `WEB2301`. Demo lessons are tied to the date when `seed.sql` was loaded. To show a QR code on another day, create a lesson for today.

### Deployment

The site, API and PostgreSQL are hosted on Render. The settings are described in `render.yaml`: Render builds React, starts Express and fills in `DATABASE_URL` and `JWT_SECRET` itself. Before the server starts, `db/setup.js` checks the database: if it is empty, the script loads `db/schema.sql` and `db/seed.sql`; existing data is left untouched.

### Defense walkthrough

1. Log in as the teacher and choose **«Показать QR»** (Show QR) → **«Открыть QR на 5 минут»** (Open QR for 5 minutes). The **«Крупный QR»** (Large QR) button opens the code for a projector.
2. Open the link under the code in a private window, log in as the student and click **«Подтвердить посещение»** (Confirm attendance). To scan with a phone, open the teacher dashboard at the computer's network address, for example `http://192.168.1.20:5173`. The phone and the computer must be on the same local network, and the port must be reachable from the phone.
3. Refresh the student list in the journal and show the row with the `qr` source in the `attendance` table.

In the student dashboard you can also click **«Отсканировать QR»** (Scan QR) and take a photo of the code. The photo is processed in the browser and is not sent anywhere.

## API

All paths start with `/api`. Protected routes require the `Authorization: Bearer <token>` header. Errors are returned as JSON with an `error` field.

| Method | Path | Access | Action |
|---|---|---|---|
| GET | `/health` | Public | Check the database connection |
| POST | `/auth/register` | Public | Register a student |
| POST | `/auth/login` | Public | Log in and get a JWT |
| GET | `/courses` | Student or teacher | Get your courses |
| POST | `/courses/join` | Student | Join a course by code |
| GET | `/lessons` | Student or teacher | Get your schedule |
| POST | `/lessons` | Teacher | Create a lesson |
| PATCH | `/lessons/:id` | Teacher of the lesson | Change the topic, date, time or room (only the changed fields are needed) |
| DELETE | `/lessons/:id` | Teacher of the lesson | Delete a lesson and its marks |
| GET | `/lessons/:id/attendance` | Teacher of the lesson | Get the group list with marks |
| PUT | `/lessons/:id/attendance/:studentId` | Teacher of the lesson | Set or remove a mark |
| POST | `/lessons/:id/qr` | Teacher of the lesson | Open a QR code or return the active one |
| DELETE | `/lessons/:id/qr` | Teacher of the lesson | Close QR check-in |
| POST | `/check-ins/:code` | Student of the course | Confirm attendance |

To try the API, log in with a wrong password (`401`), open a QR code as a student (`403`), confirm the same attendance twice (`409`) and request a deleted lesson through the journal route (`404`). In `POST /lessons`, an invalid date returns `400`, and successful creation returns `201`.

## Tests

```bash
npm test
```

The tests send real HTTP requests to the API and check login, roles, lesson CRUD, joining a course, the journal, QR codes and a lost database connection. They need a running PostgreSQL server and a filled-in `.env`. A temporary schema is created in the same database and removed after the run. Application data is not changed.

### Postman

Import `postman/sso-2.0.postman_collection.json` and run the requests from top to bottom. The collection saves the tokens, lesson number and QR code by itself, checks the status codes and deletes the created lesson at the end. It expects the data from `seed.sql` and the address `http://localhost:3001`, which can be changed in the `baseUrl` variable.

## Development history

Before December 23, 2026 the project was developed without Git. The stages and dates below were reconstructed from the chat history with an AI assistant.

| When | What was done |
|---|---|
| December 1 | Teacher and student dashboards, schedule |
| December 3 | Lessons API, registration and login, PostgreSQL schema |
| December 4 | QR attendance and manual marks in the journal |
| December 7 | Single lesson list, new design and the SSO 2.0 name |
| December 11–12 | QR scanner for photos, fixes for Wi-Fi and session expiry |
| December 23 | Git added. Fixes, server split into layers, automated tests and a Postman collection |
| December 25 | Published on GitHub and deployed to Render |

The `main` branch contains the regular history starting from December 23. The `early-stages` branch shows the early stages step by step: it is a reconstruction, and its commits were created on December 24, 2026.

## Screenshots

![Teacher schedule](screenshots/schedule.jpg)

![Student dashboard on mobile](screenshots/student.jpg)

![Teacher QR code and journal](screenshots/qr.jpg)
