# VetStock

Veterinary medicine inventory and billing system — React + Tailwind frontend, Express + TypeScript API, PostgreSQL with Drizzle ORM.

## Requirements

- Node.js 20 or newer
- PostgreSQL 14 or newer, installed and running

## First-time setup

1. **Install packages** (from the project root):

   ```bash
   npm install
   ```

2. **Create the database** (in psql or pgAdmin):

   ```sql
   CREATE DATABASE vetstock;
   ```

3. **Create the environment file:**

   ```bash
   cp server/.env.example server/.env
   ```

   Open `server/.env` and set `DATABASE_URL` to your PostgreSQL user, password and database.

4. **Create the tables and load sample data:**

   ```bash
   npm run db:migrate
   npm run db:seed
   ```

5. **Start both apps:**

   ```bash
   npm run dev
   ```

   - App: http://localhost:5173 (open **System status** in the sidebar to check the connection)
   - API: http://localhost:4000/api/health

Sample logins (created by the seed, used from the Login module onward):
`owner / ChangeMe@123` and `billing / ChangeMe@123` — change `SEED_OWNER_PASSWORD` in `.env` before seeding to use your own.

## Commands (run from the root)

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the API and the React app together |
| `npm run db:generate` | Creates a new migration after you change a table in `server/src/db/schema` |
| `npm run db:migrate` | Applies pending migrations to the database |
| `npm run db:seed` | Loads sample data (skips if data already exists) |
| `npm run db:reset` | Wipes the database, re-applies migrations and re-seeds (development only) |
| `npm run typecheck` | Type-checks both apps |
| `npm run lint` / `npm run format` | Lint and auto-format the code |
| `npm run build` | Production build of both apps |

## Project layout

```
client/   React app (Vite + Tailwind)
  src/api/          calls to the backend
  src/components/   layout and shared UI
  src/features/     one folder per module (billing, inventory, ...)
  src/routes/       page routes
  src/lib/          formatting helpers
server/   Express API
  src/config/       environment variables
  src/db/schema/    table definitions (Drizzle)
  src/db/seed/      sample data
  src/middleware/   validation, error handling (auth added in the Login module)
  src/modules/      one folder per module: routes, controller, service, repository, validation
  src/utils/        shared helpers
  drizzle/          generated SQL migrations (commit these)
```

## Ground rules

- Money and quantities are exact decimals (`NUMERIC`) and travel as strings in the API. Never do money maths with JavaScript numbers.
- Stock is stored in base units (tablet, ml, g, vial). Packs are only for entry and display.
- Only the inventory service may change batch quantities, and every change writes a `stock_movements` row.
- API success responses are `{ data }`; errors are `{ error: { code, message, details } }`.
