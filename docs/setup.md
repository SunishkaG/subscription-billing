# Run Locally

## Prerequisites

- Node.js 20+ (tested on Node 26)
- npm
- A PostgreSQL database (Supabase free tier or local PostgreSQL 15+)

## Setup Steps

1. Clone the repository and install dependencies:
   ```bash
   git clone https://github.com/SunishkaG/subscription-billing.git
   cd subscription-billing
   npm install
   ```

2. Copy `.env.example` to `.env` and fill in your PostgreSQL connection strings:
   ```bash
   cp .env.example .env
   ```
   - `DATABASE_URL`: Pooled connection string (used at runtime, e.g., Supabase transaction pooler on port `6543` with `?pgbouncer=true`).
   - `DIRECT_URL`: Direct connection string (used by Prisma Migrate, e.g., port `5432`).

3. Apply database migrations and generate the Prisma client:
   ```bash
   npx prisma migrate deploy
   npx prisma generate
   ```

4. (Once Phase 8 seed script is added) Seed demo data:
   ```bash
   npm run db:seed
   ```

5. Start the development server:
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

## Checks

- Type check: `npm run typecheck`
- Lint: `npm run lint`
- Unit & integration tests: `npm test`
- Production build: `npm run build`
