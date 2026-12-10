# HireSync

Live coding interviews in the browser. The interviewer and candidate share a Monaco editor, run code, talk over video and chat, all in one room.

## What's in it

- **Shared editor** – Monaco with live sync and the other person's cursor. Code is saved to MongoDB as you type.
- **Run code in the browser** – JavaScript and TypeScript run in a Web Worker, Python runs on Pyodide. Both people see the output. Infinite loops are stopped after a few seconds.
- **Video and audio** – peer-to-peer WebRTC (STUN by default, optional TURN). Camera and mic are only requested when you switch them on.
- **Chat** – with typing indicator and unread badge, kept with the interview.
- **Interview flow** – create an interview from the question bank, share the invite link, start it (timer runs), end it (room becomes read-only).
- **Question bank** – six seeded problems with starter code in JS, TS and Python.
- **Responsive** – three-column room on desktop, tabbed Problem / Code / Call / Chat on phones. Light and dark themes.

## Demo accounts

Seeded on every API boot (`SEED_DEMO=true`), password `password123`:

| Role | Email |
|------|-------|
| Interviewer | `interviewer@hiresync.dev` |
| Candidate | `candidate@hiresync.dev` |

Both are attached to the demo room "Two Sum warm-up". Open one account in a private window to see both sides of the interview.

## Stack

| Part | Tech |
|------|------|
| `client/` | React 18, TypeScript, Vite, Tailwind, React Query, Zustand, Monaco, Socket.IO client |
| `server/` | Node 20, Express, Socket.IO, Mongoose (MongoDB), JWT auth, optional Redis |
| `sandbox-service/` | Optional Docker runner for server-side execution (C++, Go, Java, Rust) |

## Run locally

Needs Node 20+ and a MongoDB (local or Atlas).

```bash
npm install
cp server/.env.example server/.env   # set MONGODB_URI
cp client/.env.example client/.env
npm run dev                          # API on :3001, web on :3000
```

## Deploy

### 1. MongoDB Atlas
Create a free cluster, a database user, allow `0.0.0.0/0` under Network Access, and copy the connection string (add a database name, e.g. `/hiresync`).

### 2. API on Render
New → Blueprint → pick this repo. `render.yaml` creates `hiresync-api` and generates the JWT secrets. Fill in:

- `MONGODB_URI` – the Atlas string
- `CORS_ORIGIN` – your Vercel URL, e.g. `https://hiresync.vercel.app` (comma-separate several)
- `CLIENT_URL` – the same Vercel URL (used for invite links and OAuth redirects)

Health check: `https://<service>.onrender.com/api/v1/health`.

### 3. Web app on Vercel
Import the repo, set **Root Directory** to `client` and add `VITE_API_URL=https://<service>.onrender.com`. `client/vercel.json` handles SPA routing.

### Notes
- Without `REDIS_URL` the API keeps presence and chat in memory, so run a single instance (the free plan does). Add Render Key Value and set `REDIS_URL` to scale out.
- Free Render services sleep when idle; the first request after a while takes ~30 seconds.
- Server-side execution needs `SANDBOX_SERVICE_URL` + `REDIS_URL` and a host that can run Docker; otherwise the room uses in-browser execution.
- For calls between networks that block peer-to-peer traffic, set `VITE_TURN_URL`, `VITE_TURN_USERNAME`, `VITE_TURN_PASSWORD`.
