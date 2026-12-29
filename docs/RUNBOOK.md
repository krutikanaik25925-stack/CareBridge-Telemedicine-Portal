# Engineering operations and scaling runbook

## Local start

- Confirm PostgreSQL is running and the `telemedicine_portal` database exists.
- Confirm `server/.env` has the correct database URL and a local JWT secret.
- From the repository root: `npm install`, `npm run install:all`, `npm run db:generate`, `npm run db:migrate`, `npm run dev`.
- Frontend: `http://localhost:5173`; API: `http://localhost:5000`; Swagger: `http://localhost:5000/api/docs`.

## Docker start

- Install Docker Desktop and start it.
- From the project root run `docker compose up --build -d`.
- Web app: `http://localhost:8080`; API: `http://localhost:5000`.
- Logs: `docker compose logs -f server` or `docker compose logs -f client`.
- Stop: `docker compose down`. Keep the database volume by default.
- To permanently delete the local demo database, use `docker compose down -v` (this deletes the stored database data).

## Database migrations and backup

- Development migration: `npm run db:migrate` from the project root.
- Generate Prisma client after schema changes: `npm run db:generate`.
- Before a production migration, take a verified PostgreSQL backup and test restore in a staging environment.
- Example local backup: `pg_dump -h localhost -p 5432 -U postgres -d telemedicine_portal -F c -f telemedicine_portal.backup`.
- Example restore to an empty database: `pg_restore -h localhost -p 5432 -U postgres -d telemedicine_portal --clean telemedicine_portal.backup`.

## Health and troubleshooting

- `GET /api/health` should return `{ "status": "ok", "service": "telemedicine-api" }`.
- If API cannot connect, check PostgreSQL service, port, database name, username/password in `server/.env`.
- If port 5000 or 5173 is busy, stop the other process using that port before restarting.
- If Prisma client errors after schema changes, run `npm run db:generate` and restart the dev server.
- If browser API requests fail, confirm both terminal processes are running and `CLIENT_URL` matches the frontend origin.
- Video calls require browser camera/microphone permission; some network combinations need a TURN relay server.
- Redis caches the doctors directory for 300 seconds (5 minutes).
- If Redis is unavailable, the application continues using PostgreSQL directly.

## Production hardening backlog

Before any real-world healthcare use: formal threat model, penetration test, encryption at rest and in transit, secure cookie authentication and CSRF defense, OAuth2 provider integration if required, verified patient-doctor consent relationships, audit logs, secrets manager, backups/restore drills, monitoring/alerting, TURN infrastructure, privacy/legal/clinical compliance review, and incident-response procedures.

Refresh-token rotation and logout revocation are implemented, but production-grade token-family reuse detection is not included.