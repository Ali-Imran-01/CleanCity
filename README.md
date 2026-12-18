# CleanCity — Community Waste & Sanitation Complaint System

A full-stack web app where citizens report sanitation problems (with a photo and a map pin), follow
progress with a tracking ID, and where staff and administrators manage the complaints.

**Stack:** React 18 + Vite · Express 4 · MongoDB (Mongoose 8) · JWT + bcrypt · Leaflet maps

## Features

| Area | What you get |
| --- | --- |
| Citizens | Register / login, report an issue (category, Pakistan province → city, area, description), upload a photo, pin the location (click the map, drag the pin or "use my location"), unique tracking ID, "My complaints" with filters, rate resolved complaints |
| Public | Track any complaint by ID (progress timeline, no personal data), live map where marker colour = status (**Resolved = green**), home-page statistics |
| Staff | Workspace with only the complaints assigned to them; set *In Progress* / *Resolved* and write a public progress note |
| Administrator | Dashboard with KPIs and status chart, search / filter / paginate all complaints, assign staff, change any status (a reason is required to reject), delete spam (photo removed too), create staff accounts, activate / deactivate users |
| Accounts | **Email verification** after registration (6-digit code) and **forgot password** (reset with a code emailed to the account's own address; every older session is signed out after a reset) |
| Admin security | One-time **first-time setup page**, optional **email OTP** on every admin login, lockout after repeated wrong passwords |

## Quick start

Requirements: **Node.js 18.18+** and **MongoDB** running locally (or a MongoDB Atlas connection string).

```bash
# 1. install server + client dependencies (once)
npm run install:all

# 2. start API (port 5000) and React app (port 5173) together
npm run dev
```

Open **http://localhost:5173**.

The `.env` file in the project root is already filled in for local development (local MongoDB, freshly
generated `JWT_SECRET` and `ADMIN_SETUP_KEY`). Change it if your MongoDB runs elsewhere.

### Create the administrator (first time only)

1. Open `/login` — a banner says *"No administrator exists yet"* → click **Set up the administrator account**.
2. Enter the `ADMIN_SETUP_KEY` value from your `.env`, a name and an email → **Continue**.
3. Choose a password (and enter the emailed 6-digit code if OTP is on) → you are logged in as administrator.

The page disables itself as soon as an administrator exists. Prefer not to use the page? Put `ADMIN_EMAIL` and
`ADMIN_PASSWORD` (12+ characters) in `.env`; the administrator is then created automatically at start-up when none exists.

### Run like production (one port)

```bash
npm run build     # builds the React app into client/dist
npm start         # Express serves the API and the built website on http://localhost:5000
```

### Scripts

| Command | Purpose |
| --- | --- |
| `npm run install:all` | install root (server) and `client/` dependencies |
| `npm run dev` | API with auto-restart + Vite dev server (hot reload) |
| `npm run build` / `npm start` | production build / start |
| `npm test` | run all automated tests (no MongoDB needed) |
| `npm run test:email` | send one test email with the SMTP / Gmail settings from `.env` (`npm run test:email -- someone@x.com` to choose the receiver) |

## Project structure

```
CleanCity/
├── client/                    React + Vite app
│   ├── index.html · vite.config.js · package.json · .env.example
│   ├── public/                favicon
│   └── src/
│       ├── main.jsx · App.jsx            providers + route table
│       ├── pages/                        Home, Report, Track, Map, Login, Register, AdminSetup,
│       │                                 MyComplaints, AdminDashboard, NotFound
│       ├── components/                   Navbar, Layout, ComplaintCard, MapView, LocationPicker,
│       │                                 ImageUpload, ComplaintManager, UserManagement, StatusChart …
│       ├── context/                      AuthContext (session), MetaContext (lists/colours), ToastContext
│       ├── services/                     api.js (only place that calls fetch) + one file per API area
│       ├── utils/                        format helpers, Leaflet helpers
│       └── styles/                       base · layout · home · pages · dashboard · map (.css)
├── server/
│   ├── server.js · app.js                start-up / Express app
│   ├── config/                           env.js (validated settings), db.js, constants.js, locations.js
│   ├── models/                           User, Complaint, Otp
│   ├── controllers/                      auth, admin, complaint
│   ├── routes/                           auth, complaint, admin (+ index.js)
│   ├── middleware/                       auth (JWT + roles), upload, rate limits, sanitize, error
│   ├── utils/                            validators, tokens, OTP service, email, image check, …
│   ├── uploads/                          complaint photos (git-ignored)
│   └── tests/                            unit tests, API contract test, full API scenario tests
├── .env · .env.example · .gitignore · package.json · README.md
```

## Configuration (`.env`)

| Variable | Notes |
| --- | --- |
| `MONGODB_URI` | `mongodb://127.0.0.1:27017/cleancity` locally, or an Atlas `mongodb+srv://…` string |
| `JWT_SECRET` | **required**, 32+ random characters |
| `ADMIN_SETUP_KEY` | secret (12+ chars) that unlocks the one-time admin setup page |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` | optional: auto-create the administrator at start-up (password 12+ chars) |
| `ADMIN_OTP` | `auto` (default) · `on` · `off`. `auto` = emailed code required when SMTP is configured; always required in production |
| `ALLOW_ANY_LOCATION` | `true` lets pins be placed anywhere in the world. Only for testing "Use my current location" outside Pakistan; by default pins must be inside Pakistan |
| `USER_OTP` | `auto` (default) · `on` · `off`. Citizen email verification: after registering, a 6-digit code is emailed and the account works only after it is entered. Same rules as `ADMIN_OTP` |
| `SMTP_HOST/PORT/SECURE/USER/PASS`, `MAIL_FROM` | email for admin and citizen codes. **Required in production.** In development without SMTP the code is printed in the server console. See *Sending real emails with Gmail* below |
| `CLIENT_URL` | allowed browser origin(s) for CORS (comma separated) |
| `TRUST_PROXY` | set to `1` behind a reverse proxy so rate limiting sees real client IPs |
| `MAX_IMAGE_MB` | photo size limit (default 5) |

`client/.env.example`: `VITE_API_URL` is only needed when the API is on a different domain than the website.

## Roles

| Role | Can |
| --- | --- |
| `citizen` (public sign-up) | report complaints, see and rate their own complaints |
| `staff` (created by the administrator) | see complaints assigned to them, set *In Progress* / *Resolved* + note |
| `admin` | everything above plus assign, any status, delete, user management |

Browsers can never choose a role: public registration always creates a citizen.

## API reference

Every response is JSON. Errors look like `{ "success": false, "message": "…", "errors": ["…"] }`.
Authenticated calls send `Authorization: Bearer <token>`.

| Method & path | Who | Body / query → response |
| --- | --- | --- |
| `GET /api/health` | public | `{ status, database, uptime }` |
| `GET /api/meta` | public | categories, statuses, `statusColors`, `locations`, `imageMaxMB`, `mapBounds` |
| `GET /api/complaints/stats` | public | `{ stats: { total, resolved, inProgress, rejected, byStatus } }` |
| `GET /api/complaints/map?status=` | public | `{ complaints: [{ id, trackingId, category, status, city, area, lat, lng }] }` |
| `GET /api/complaints/track/:trackingId` | public | `{ complaint }` — progress only (no photo, no personal data) |
| `POST /api/auth/register` | public | `{ name, email, password }` → `201 { token, user }` **or** (email verification on) `201 { requiresEmailVerification, challengeToken, email, message }` |
| `POST /api/auth/login` | public | `{ email, password }` → `{ token, user }` **or** (admin with OTP) `{ requiresOtp, challengeToken, email, message }` **or** (citizen not yet verified) `{ requiresEmailVerification, challengeToken, email, message }` |
| `POST /api/auth/admin/verify-otp` | public | `{ challengeToken, code }` → `{ token, user }` |
| `POST /api/auth/admin/resend-otp` | public | `{ challengeToken }` (60 s cooldown) |
| `POST /api/auth/verify-email` | public | `{ challengeToken, code }` → `{ token, user }` (citizen email verification) |
| `POST /api/auth/resend-verification` | public | `{ challengeToken }` (60 s cooldown) |
| `POST /api/auth/forgot-password` | public | `{ email }` → `{ challengeToken, email, message }` — the same answer for unknown addresses, so it cannot be used to find out who is registered |
| `POST /api/auth/reset-password` | public | `{ challengeToken, code, password }` → `{ message }` (60 s cooldown on new codes, 5 attempts per code) |
| `GET /api/auth/me` | signed in | `{ user }` |
| `GET /api/admin/setup/status` | public | `{ needsSetup, setupConfigured, otpRequired }` |
| `POST /api/admin/setup/request` | public* | `{ setupKey, name, email }` → `{ challengeToken, otpRequired, email, message }` |
| `POST /api/admin/setup/verify` | public* | `{ challengeToken, code?, password }` → `201 { token, user }` |
| `POST /api/complaints` | signed in | multipart: `title, description, category, province, city, area, address?, lat?, lng?, image?` → `201 { complaint }` |
| `GET /api/complaints/mine?status=&page=&limit=` | signed in | `{ complaints, pagination }` |
| `POST /api/complaints/:id/feedback` | owner | `{ rating 1-5, comment? }` (resolved complaints, once) |
| `GET /api/admin/complaints?status=&category=&q=&page=&limit=` | staff, admin | `{ complaints, pagination }` (staff: assigned only) |
| `PATCH /api/admin/complaints/:id/status` | staff, admin | `{ status, note? }` |
| `PATCH /api/admin/complaints/:id/assign` | admin | `{ staffId }` |
| `DELETE /api/admin/complaints/:id` | admin | removes the complaint and its photo |
| `GET /api/admin/staff` · `POST /api/admin/staff` | admin | staff list · `{ name, email, password }` |
| `GET /api/admin/users?role=&q=&page=&limit=` | admin | `{ users, pagination }` |
| `PATCH /api/admin/users/:id/active` | admin | `{ isActive }` |

\* only works while no administrator exists, and needs the setup key.

## Images and maps

**Location on the report form:** *Use my current location* shows a blue dot (where you are, with its accuracy circle), zooms the map there and drops the green pin on it. Click the map or drag the pin to the exact spot of the problem. The public map page has *Show my location* for the blue dot. The browser only shares the location on `https://` pages or `http://localhost`, and the user must allow it.

* Photos: JPG / PNG / WEBP, size-limited, stored in `server/uploads` under random names; the file's real
  content is checked (not just the browser's claim); files are deleted when a request fails or a complaint is deleted.
  They are served from `/uploads/<name>` and shown in the complaint cards.
* Maps: Leaflet + OpenStreetMap tiles (internet needed for the tiles). Marker colours come from the server
  (`/api/meta`): Submitted gold · Verified blue · Assigned teal · In Progress purple · **Resolved green** · Rejected red.
  Pins outside Pakistan are rejected. Map popups are built from text nodes, so user-written text can never run as HTML.

## Tests

`npm test` runs, without needing MongoDB or SMTP:

* validators, OTP / token / image-signature helpers, configuration rules
* an **API contract test**: every call written in `client/src/services` must match a server route, and every server route must be used
* **full API scenarios** (admin setup, OTP, login lockout, uploads incl. fake images, complaint workflow, staff permissions,
  feedback, user management, deletion, NoSQL-injection attempts) run against the real Express app and Mongoose models
  with a small in-memory MongoDB stand-in (`server/tests/helpers/fakeMongo.js`), in three administrator modes

Not covered by automated tests: a real MongoDB server, real SMTP delivery and real OpenStreetMap tiles.

## Security measures

bcrypt password hashing · JWT sessions (expire after 7 days; deactivated users are cut off immediately) · account lockout after
5 wrong passwords · emailed OTP codes (admin sign-in, email verification, password reset) with attempt limit and expiry · sessions end when the password is reset · emailed admin OTP with attempt limit and expiry · one-time admin setup protected by a secret key ·
rate limits · Helmet security headers + CSP · CORS allow-list · request-body size limits · MongoDB operator stripping ·
server-side validation of every input · role checks on every protected route · safe map popups (no `innerHTML`).

Note: the session token is kept in `localStorage`, so keep the site free of third-party scripts.
In production use HTTPS and set `TRUST_PROXY=1` if a proxy sits in front of the server.

## Upgrading from the flat (v1) version

* Your existing MongoDB data keeps working (same users, complaints, tracking IDs and photo paths).
  Use the same `MONGODB_URI` — including the database name — to see the old data.
* An old `.env` with `ADMIN_EMAIL` / `ADMIN_PASSWORD` works unchanged (add a `JWT_SECRET` of 32+ characters if it lacks one).
* Old photos in `uploads/` can be copied into `server/uploads/`.

## Sending real emails with Gmail

CleanCity emails 6-digit codes to administrators (sign-in) and to citizens (email verification after registration).

1. Use a Gmail account and turn on **2-Step Verification** for it.
2. Create an **App Password** at <https://myaccount.google.com/apppasswords> (16 characters; your normal Gmail password does not work).
3. Fill these lines in `.env` (the spaces in the App Password are ignored):

   ```
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=587
   SMTP_SECURE=false
   SMTP_USER=yourname@gmail.com
   SMTP_PASS=your-16-character-app-password
   MAIL_FROM=CleanCity <yourname@gmail.com>
   ```
4. Restart the server and run `npm run test:email`. At start-up the server also prints `Email ready` or `Email is NOT working` with the reason.
5. Free Gmail allows about 500 emails per day, which is plenty for a course project. For a real website with many users, use a transactional email service on your own domain; only the `SMTP_*` values change.

Tips: check the Spam folder the first time; if port 587 is blocked on your network use `SMTP_PORT=465` and `SMTP_SECURE=true`. Never commit `.env` or share the App Password.

## Troubleshooting

* **"CleanCity cannot start" in the browser** — the API is not running; check the terminal running `npm run dev`.
* **`MongoDB … ECONNREFUSED`** — start MongoDB or fix `MONGODB_URI`.
* **`Invalid configuration: JWT_SECRET …`** — set a 32+ character `JWT_SECRET` in `.env`.
* **Codes are not arriving** — run `npm run test:email`; it prints the exact Gmail problem (usually the App Password or 2-Step Verification).
* **Port 5000 busy (macOS AirPlay)** — set `PORT=5001` in `.env` and `VITE_PROXY_TARGET=http://localhost:5001` in `client/.env`.
