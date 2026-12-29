# System architecture and database blueprint

## Logical architecture

```mermaid
flowchart TD
  U[Patient / Doctor browser] --> FE[React + TypeScript + Vite]
  FE -->|HTTPS JSON + JWT| API[Express REST API]
  FE <-->|Socket.IO signaling| API
  FE <-->|WebRTC peer media| PEER[Other participant browser]
  API --> AUTH[JWT authentication + RBAC]
  API --> ORM[Prisma data access]
  ORM --> DB[(PostgreSQL)]
API -. caches doctors list for 300 seconds .-> REDIS[(Redis)]
  API --> DOCS[OpenAPI / Swagger]
```

## Request flow

1. The browser sends credentials to `/api/auth/register` or `/api/auth/login`.
2. The API hashes passwords with bcrypt and returns a signed JWT.
3. The browser sends the JWT in the `Authorization: Bearer` header for protected routes.
4. Authentication middleware verifies the token; route handlers enforce patient/doctor role permissions.
5. Prisma reads/writes normalized PostgreSQL tables. Appointment and record lookups have composite indexes.
6. Socket.IO relays WebRTC offer/answer/ICE signaling. Actual audio/video media is peer-to-peer using WebRTC.



## Refresh Token Management

- Access tokens are short-lived JWTs with a 15-minute expiry.
- Refresh tokens are stored as SHA-256 hashes in PostgreSQL.
- Refresh tokens are rotated when a refresh request succeeds.
- Logout revokes the stored refresh token.
## ER diagram

```mermaid
erDiagram
  USER ||--o{ APPOINTMENT : books_as_patient
  USER ||--o{ APPOINTMENT : receives_as_doctor
  USER ||--o{ MEDICAL_RECORD : owns_as_patient
  USER ||--o{ MEDICAL_RECORD : authors_as_doctor
  USER ||--o{ REFRESH_TOKEN : owns
  USER {
    string id PK
    string name
    string email UK
    string passwordHash
    enum role
    string specialization
    datetime createdAt
  }
  APPOINTMENT {
    string id PK
    string patientId FK
    string doctorId FK
    datetime scheduledAt
    string reason
    enum status
    datetime createdAt
  }
  MEDICAL_RECORD {
    string id PK
    string patientId FK
    string doctorId FK
    string diagnosis
    string prescription
    string notes
    datetime createdAt
  }
  REFRESH_TOKEN {
    string id PK
    string tokenHash UK
    string userId FK
    datetime expiresAt
    datetime revokedAt
    datetime createdAt
  }
```

## Security boundaries

- Browser: stores demo JWT in localStorage; production should prefer secure, HttpOnly, SameSite cookies and a CSRF strategy.
- API: Helmet, CORS allowlist, request rate limiting, Zod validation, bcrypt password hashing, JWT verification, role checks.
- Database: only the API should connect; use a least-privilege DB account in deployment.
- Secrets: local `.env` only; never commit secrets. Production needs a secret manager and TLS.
- Redis: Redis is used to cache the doctors list for 300 seconds. If Redis is unavailable, the application falls back to PostgreSQL.
## Scaling notes

- Add pagination to list endpoints and tune indexes against real query plans.
- Use Redis for shared cache, Socket.IO adapter, and rate-limit state when horizontally scaling.
- Add a TURN service for WebRTC connectivity across restrictive NAT/firewall networks.
- Put API and frontend behind a TLS reverse proxy; use managed PostgreSQL backups and monitoring.
