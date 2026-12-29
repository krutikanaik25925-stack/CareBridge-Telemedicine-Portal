# CareBridge — Healthcare Telemedicine, Appointment Booking & EHR Portal

A full-stack educational major-project implementation based on the supplied project brief. It includes a React + TypeScript frontend, Node.js + Express API, PostgreSQL relational database with Prisma, JWT authentication, role-based access, Redis connection hook, Socket.IO real-time signaling, a WebRTC video-call demo, OpenAPI/Swagger docs, Docker Compose, and a basic CI workflow.

> **Important:** This is a student demonstration, not a production medical system. Do not enter real patient data. It has not undergone clinical, legal, penetration, or privacy compliance review. The video-call feature is a basic WebRTC demonstration and is not suitable for real telehealth without further security and infrastructure work.

## Features

- Patient and doctor registration/login with bcrypt password hashing, short-lived JWT access tokens, and rotating refresh tokens
- Separate patient and doctor dashboard views
- Doctor directory and appointment booking
- Doctor appointment confirmation/completion/cancellation
- Patient medical-record viewing; doctors can create records for registered patients
- WebRTC camera/microphone demo with Socket.IO signaling
- PostgreSQL data models, Prisma migrations, indexed appointment/record queries
- Redis caching for the doctors directory (300-second cache with PostgreSQL fallback)
- Refresh-token rotation and logout revocation
- API rate limiting, Helmet headers, input validation with Zod
- Swagger UI at `http://localhost:5000/api/docs`
- Health endpoint at `http://localhost:5000/api/health`
- Docker Compose for PostgreSQL and Redis

## Requirements

- Node.js 20 or newer (LTS recommended)
- PostgreSQL 14+ (or Docker Desktop to run the included database container)
- VS Code recommended
- Chrome or Edge recommended for the video demo

## Easiest setup using an existing local PostgreSQL installation

1. Extract this ZIP file.
2. Open the extracted `telemedicine-portal` folder in VS Code.
3. In pgAdmin, create a database named **telemedicine_portal**. Keep your existing PostgreSQL server running.
4. In VS Code, open **Terminal → New Terminal**. If PowerShell blocks scripts, choose Command Prompt (CMD) from the terminal dropdown.
5. Copy and paste these commands one at a time:

```bash
npm install
npm run install:all
```

6. Make a copy of `server/.env.example` and name the copy `.env` (the file must be inside the `server` folder). Its default database URL assumes PostgreSQL is running on port 5432 with username `postgres` and password `postgres`. If your PostgreSQL password is different, edit only the password part of `DATABASE_URL` to match your own password.
7. In the VS Code terminal, run:

```bash
npm run db:generate
npm run db:migrate
npm run dev
```

8. Open **http://localhost:5173** in your browser. Keep the terminal open while using the project.

The API runs on `http://localhost:5000`. Swagger docs are at `http://localhost:5000/api/docs`.

## Alternative: start PostgreSQL and Redis with Docker

If you prefer Docker Desktop, run this from the project root:

```bash
docker compose up -d
```

The included compose file maps PostgreSQL to host port **5433** to avoid clashing with an already-installed PostgreSQL service. In `server/.env`, use:

```env
DATABASE_URL="postgresql://postgres:postgres@localhost:5433/telemedicine_portal?schema=public"
REDIS_URL="redis://localhost:6379"
```

Then run the Prisma and development commands from step 7. Redis is optional; the API continues if Redis is unavailable.
The doctors directory is cached in Redis for 300 seconds. If Redis is unavailable, doctor data is fetched directly from PostgreSQL.

## First-time demo walkthrough

1. Open the app and choose **Create account**.
2. Create a doctor account (choose Doctor and enter a specialization).
3. Sign out and create a patient account.
4. As patient, choose **Book appointment**, select the doctor, choose a future date/time, and enter a reason.
5. Sign out and sign in as the doctor. Confirm or decline the appointment.
6. As doctor, choose **Add medical record**, select the patient, and save a sample diagnosis/prescription.
7. Sign back in as patient to view the saved record.
8. For the video demo, open the appointment page and use Join, or open a confirmed appointment. To demonstrate two-way video, two participants must open the app from separate browser sessions/devices and join the same room. Camera/microphone permission is required. The demo may need a TURN server for networks where direct peer connectivity is blocked.

## API endpoints

- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/doctors`
- `GET /api/patients` (doctor only)
- `GET /api/appointments`
- `POST /api/appointments` (patient only)
- `PATCH /api/appointments/:id/status` (doctor only)
- `GET /api/records`
- `POST /api/records` (doctor only)
- `GET /api/health`

Authenticated endpoints require `Authorization: Bearer <token>`.

## Project structure

```text
telemedicine-portal/
├── client/                 # React + TypeScript + Vite frontend
│   └── src/                # Dashboard, booking, records, video UI, styles
├── server/                 # Express + TypeScript backend
│   ├── prisma/schema.prisma
│   └── src/routes/          # Authentication and portal API routes
├── docker-compose.yml      # PostgreSQL + Redis
└── README.md
```

## Notes / known limitations

- This project is a functional academic starter, not an enterprise-certified deployment.
- OAuth2 provider login, payment webhooks, email/SMS notifications, automated backups, full audit logs, and production-grade encryption/key management are not implemented. Refresh-token rotation and logout revocation are implemented, but production-grade token-family reuse detection is not included.
- Medical records are protected by login and role checks in the API, but production use would require stricter patient-doctor consent relationships, audit trails, encryption at rest, secure secret management, and compliance review.
- Appointment conflict detection and calendar integrations are not included in this first version.
- The API uses a development JWT fallback only to make local setup straightforward. Set a long random `JWT_SECRET` before any shared deployment.

Additional deliverables are in `docs/ARCHITECTURE.md` (architecture and ER diagram), `docs/RUNBOOK.md` (operations, backup/migration and troubleshooting), and `server/openapi.yaml` (OpenAPI specification). Dockerfiles and a GitHub Actions build workflow are included.
