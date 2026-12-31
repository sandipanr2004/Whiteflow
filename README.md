# Whiteflow

A real-time collaborative whiteboard and diagramming platform built with **React**, **Vite**, **tldraw**, **Spring Boot microservices**, and **Neon Serverless PostgreSQL** with **Neon Managed Better Auth**.

---

## Architecture

Whiteflow is composed of a React frontend and three Spring Boot microservices backed by PostgreSQL:

| Service | Port | Description |
| :--- | :--- | :--- |
| **Frontend (React + Vite)** | `5173` | Interactive whiteboard UI (`tldraw`), dashboard, sharing, settings, and Neon Auth flows |
| **Board Service** (`board-service`) | `8080` | Board persistence, CRUD operations, and file/PDF/image exports |
| **Auth Backend** (`auth-backend`) | `8081` | Legacy Spring Security / OAuth2 authentication service |
| **Collaboration Service** (`collaboration-service`) | `8082` | Real-time WebSocket (`/ws-board`) sync, rooms, invitations, and share links |
| **PostgreSQL** | `5432` | Neon Serverless Postgres (or local Docker Postgres) |

Vite proxies API and WebSocket traffic during local development via `vite.config.js`:
- `/api/auth` → `http://localhost:8081`
- `/api/collaborate`, `/api/collaboration`, `/api/rooms`, `/api/share`, `/api/boards/:id/share`, `/ws-board` → `http://localhost:8082`
- `/api` → `http://localhost:8080`

---

## Tech Stack

- **Frontend:** React 19, Vite 8, Tailwind CSS, `@tldraw/tldraw`, Motion / Framer Motion, GSAP, `@stomp/stompjs`, `sockjs-client`, `jspdf`, `lucide-react`
- **Authentication:** Neon Managed Better Auth (`@neondatabase/auth`), Cloudflare Turnstile (`@marsidev/react-turnstile`), Email/Password with 6-digit Email OTP verification, and OAuth (Google / GitHub)
- **Backend:** Java 25, Spring Boot, Spring Data JPA, Spring WebSocket (STOMP), PostgreSQL
- **Deployment / Tooling:** Neon CLI (`neon.ts`), Cloudflare Workers (`wrangler.jsonc`), Docker Compose

---

## Prerequisites

- **Node.js** `20+` and **npm**
- **Java** `17+` (tested with Java 25) and Maven Wrapper (`./mvnw`)
- **Docker** (optional, if running PostgreSQL locally instead of Neon)

---

## Getting Started

### 1. Environment Variables

Create or verify `.env` in the project root:

```env
# Cloudflare Turnstile (dummy key for localhost testing)
VITE_TURNSTILE_SITE_KEY=1x00000000000000000000AA

# Optional custom backend URLs (leave empty to use Vite dev proxy)
VITE_API_URL=
VITE_AUTH_URL=

# Neon Auth & Postgres (populated by `neon deploy` or from Neon Console)
VITE_NEON_AUTH_URL=<your-neon-auth-url>
NEON_AUTH_BASE_URL=<your-neon-auth-url>
NEON_AUTH_JWKS_URL=<your-neon-jwks-url>
DATABASE_URL=<your-neon-postgres-url>
```

> **Note:** Never commit `.env` or any credentials to version control.

---

### 2. Database Setup

**Option A — Neon Serverless PostgreSQL (Default):**
Ensure your Neon project is linked and environment variables are pulled:
```bash
npx neon@latest deploy
```

**Option B — Local PostgreSQL via Docker:**
Starts PostgreSQL on port `5432` and initializes `whiteflow_boards` and `whiteflow_auth` using `init.sql`:
```bash
docker compose up -d
```

---

### 3. Run the Services

Open separate terminal tabs for each service:

#### Terminal 1 — Auth Backend (Port `8081`)
```bash
./run-auth.sh
```
*(Or `cd auth-backend && ./mvnw spring-boot:run`)*

#### Terminal 2 — Board Service (Port `8080`)
```bash
cd board-service
./mvnw spring-boot:run
```

#### Terminal 3 — Collaboration Service (Port `8082`)
```bash
cd collaboration-service
./mvnw spring-boot:run
```

#### Terminal 4 — Frontend (Port `5173`)
```bash
npm install
npm run dev
```

Open **`http://localhost:5173`** in your browser.

---

## Available NPM Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start the Vite development server |
| `npm run build` | Build the production bundle into `dist/` |
| `npm run lint` | Run `oxlint` across the frontend codebase |
| `npm run verify:auth` | Run `scripts/verify-neon-auth.mjs` to test Neon Auth sign-up, session read-back, and OTP dispatch |
| `npm run preview` | Build and preview with Cloudflare Wrangler (`wrangler dev`) |
| `npm run deploy` | Build and deploy to Cloudflare Workers (`wrangler deploy`) |

---

## Project Structure

```text
├── auth-backend/            # Spring Boot Auth microservice (Port 8081)
├── board-service/           # Spring Boot Board & Export microservice (Port 8080)
├── collaboration-service/   # Spring Boot WebSocket & Sharing microservice (Port 8082)
├── scripts/                 # Automated verification scripts (e.g. verify-neon-auth.mjs)
├── src/
│   ├── components/          # Whiteboard, toolbars, modals, and UI components
│   │   └── ui/demo.tsx      # Sign-in / Sign-up / Email OTP verification UI
│   ├── context/
│   │   └── AuthContext.jsx  # Neon Better Auth client & session state provider
│   ├── pages/               # Home, Dashboard, Board, Share, Settings, Login, etc.
│   └── utils/               # Shape recognizer and frontend utilities
├── docker-compose.yml       # Local PostgreSQL container setup
├── init.sql                 # Database initialization script
├── neon.ts                  # Neon project & auth configuration
├── vite.config.js           # Vite dev server & microservice proxy config
└── wrangler.jsonc           # Cloudflare Workers configuration
```
