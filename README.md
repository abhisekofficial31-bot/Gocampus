# GoCampus

Peer-to-peer campus task marketplace. Students post small urgent tasks (food, xerox, stationery…) and nearby students accept them and earn the budget.

**Stack:** React 18 + Vite + React Router + Axios · Node.js + Express · MongoDB (Mongoose) · JWT + bcrypt

## Run it

Requirements: Node 18+ and MongoDB (local, or a free Atlas cluster).

```bash
npm run install:all
cp server/.env.example server/.env     # set MONGO_URI and a long random JWT_SECRET

npm run dev:server    # API  → http://localhost:5000
npm run dev:client    # App  → http://localhost:5173  (proxies /api to the server)
```

Open two browsers, create two accounts, post a task in one and accept it in the other.

## Flow

1. Sign up / log in (JWT, passwords hashed with bcrypt).
2. **Post Task**: title, description, location, budget, urgency.
3. **Tasks**: browse/search open tasks from other students and accept one (atomic — only one helper can win).
4. Status: `pending → accepted → completed` (poster can cancel while pending).
5. Poster marks it completed; helper's earnings and completed count update.
6. Poster leaves a 1–5 rating + comment; helper's average rating updates.

## API (`/api`, Bearer token except auth)

| Route | Description |
|---|---|
| `POST /auth/register`, `POST /auth/login` | Returns `{ token, user }` |
| `GET /auth/me` | Current user + stats |
| `POST /tasks` | Create task |
| `GET /tasks?q=` | Open tasks by others |
| `GET /tasks/mine` | `{ posted, accepted }` |
| `PATCH /tasks/:id/accept` | Accept (race-safe) |
| `PATCH /tasks/:id/complete` | Poster confirms completion |
| `PATCH /tasks/:id/cancel` | Poster cancels pending task |
| `POST /reviews` | `{ taskId, rating, comment }` |

## Not included yet (from your future-scope list)
Chat (Socket.io), real payments (Razorpay), wallet, live location, notifications, admin dashboard. Earnings are tracked as simple numbers, not real money.

## Demo Mode (try it without signing up)

Click **Continue as Guest / Try Demo** on the login screen (or **Try demo** in the header).

- Guests get a temporary name and a separate guest token. Guest tokens do not work on real routes and real tokens do not work on `/api/demo`.
- Demo jobs live in their own MongoDB collection (`demojobs`), so guests never see real tasks and registered users never see demo jobs. The filtering is done on the server.
- Flow: Guest A posts a job (Pending) → Guest B accepts it → a 6-digit OTP appears **only** for Guest A → B enters it → the server checks it → the job becomes Completed and both screens show the green tick.
- Rules enforced by the API: only one guest can accept a job (unique-index lock + conditional update), the OTP is derived from a server secret and is never stored or sent to the partner, OTPs expire after 30 minutes, 5 wrong tries lock the OTP (the owner can issue a new one), only the assigned partner can submit, and each guest can have at most 10 unfinished jobs.
- Screens refresh by polling every 4 seconds, so a second browser's actions show up without reloading.

To test with two browsers: open the app in a normal window and in a private window (or on your phone), start the demo in both, post in one and accept in the other.

Automated check against a running API: `API=http://localhost:5000/api node server/scripts/demo.test.js`


Bazaar, groups and timer check against a running API (start the server with `ADMIN_EMAILS=admin@test.edu`, use a test database):
`API=http://localhost:5000/api node server/scripts/bazaar.test.js`

## Launching
See [LAUNCH.md](LAUNCH.md) for the website, Play Store and App Store steps.
