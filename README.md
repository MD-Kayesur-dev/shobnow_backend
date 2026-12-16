# NestJS Prisma Boilerplate / Template

A production-ready backend boilerplate built with **NestJS**, **Prisma ORM**, and **Redis**. This template is designed with industry-standard architecture, focusing on security, scalability, and developer experience.

## 🚀 Features

- **Framework**: [NestJS](https://nestjs.com/)
- **ORM**: [Prisma](https://www.prisma.io/)
- **Caching & State**: [Redis](https://redis.io/) (for Refresh Tokens, Rate Limiting, OTP tracking)
- **Authentication**:
  - JWT-based authentication (Access & Refresh tokens).
  - Stateful session management using Redis (Instant Logout).
  - OTP-based email verification with Brute-force protection.
  - Dynamic Bcrypt hashing.
- **Security**:
  - API Rate Limiting (`@nestjs/throttler` + Redis).
  - Environment variable validation (`class-validator` based).
  - Secure configurations.
- **Architecture**:
  - Clean modular structure (`modules`, `common`, `config`, `shared`).
  - Global Exception Filters & Response Interceptors.
  - Event Emitter for Audit Logs.
  - Swagger UI for API Documentation.

## 📦 Prerequisites

Before getting started, make sure you have the following installed:

- Node.js (v18+)
- PostgreSQL (or your preferred relational DB)
- Redis Server

## ⚙️ Setup & Installation

1. **Clone the repository**

   ```bash
   git clone <repository-url>
   cd shob-now-backend
   ```

2. **Install dependencies**

   ```bash
   npm install
   ```

3. **Environment Setup**
   Copy the example env file and fill in your configurations:

   ```bash
   cp .env.example .env
   ```

   _Make sure your `DATABASE_URL` and `REDIS_URL` are correct._

4. **Start Infrastructure (Docker)**
   If you have Docker installed, you can instantly spin up PostgreSQL and Redis without installing them on your local machine:

   ```bash
   docker-compose --profile dev up -d
   ```

5. **Database Configuration**
   Generate the Prisma client and sync the database schema:

   ```bash
   npx prisma generate
   npx prisma db push
   # or run: npx prisma migrate dev
   ```

6. **Run the Application**

   ```bash
   # development
   npm run start:dev

   # production mode
   npm run build
   npm run start:prod
   ```

## 📖 API Documentation

Once the server is running, the Swagger API documentation will be available at:
👉 **[http://localhost:3000/docs](http://localhost:3000/docs)**

## 🛡️ Authentication Flow

1. **Register**: User signs up. Account is set to `PENDING_VERIFICATION` and an OTP is sent via email.
2. **Verify OTP**: User submits the OTP. Account status changes to `ACTIVE`, and Access/Refresh tokens are returned.
3. **Login**: User verifies the password and receives a login OTP. Access/Refresh tokens are issued only after that OTP is verified. Refresh token is stored in Redis.
4. **Refresh Token**: Client uses the Refresh Token to get a new Access Token. It is validated securely against Redis.
5. **Logout**: Instantly invalidates the active Access Token and removes the Refresh Token from Redis.

### OTP email verification

- OTPs are six-digit numeric codes with a 10-minute expiry. PostgreSQL stores only a keyed HMAC hash; BullMQ stores an AES-GCM encrypted delivery payload so plaintext OTPs are not persisted in the database or Redis queue.
- A challenge allows at most five verification attempts. Successful verification consumes it once. OTP codes expire after 10 minutes; resend requests have a matching 10-minute cooldown and a five-per-hour cap. Existing IP throttles also apply.
- Public OTP request and resend responses do not disclose whether an email address belongs to an account.
- Configure independent `OTP_HASH_SECRET` and `OTP_EMAIL_ENCRYPTION_KEY` values in `.env` (at least 32 characters each). Generate each with `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`. Keep both secrets private and stable; changing them invalidates outstanding OTP hashes or queued encrypted deliveries.
- Registration sends `ACCOUNT_VERIFY`; verify with `POST /api/v1/auth/verify-otp` and `{ "email": "...", "code": "123456", "type": "ACCOUNT_VERIFY" }`.
- If registration is retried for an email whose account is still pending verification, the API responds with HTTP `409` and `error: "ACCOUNT_PENDING_VERIFICATION"`, and requests a fresh code subject to the cooldown. The frontend should route to the email verification screen; use `POST /api/v1/auth/resend-otp` if a new code is needed.
- If a pending user submits valid credentials to `POST /api/v1/auth/login`, the response has `data.requiresVerification: true` and `data.nextStep: "VERIFY_EMAIL"`; no session tokens are issued until verification succeeds.
- Password login returns a `challengeId` after the password is accepted. Verify with `POST /api/v1/auth/verify-otp` and `{ "email": "...", "code": "123456", "type": "LOGIN", "challengeId": "..." }`. The response then contains the app tokens. Resend after the cooldown with `POST /api/v1/auth/resend-otp` and `{ "email": "...", "type": "LOGIN", "challengeId": "..." }`.
- Password reset continues through `POST /api/v1/auth/forgot-password`, `POST /api/v1/auth/verify-otp` with `type: "PASSWORD_RESET"`, and `POST /api/v1/auth/reset-password`.

The secure OTP migration invalidates existing OTP challenges because the previous database rows contained plaintext codes. Apply migrations before using the updated API: `npm run db:migrate:dev` locally, or `npm run prisma:migrate` for deployment.

### Authenticated cosmetics chat (Socket.IO + Gemini)

- The chat uses Gemini for natural-language conversation and criteria extraction; PostgreSQL/pgvector retrieves active cosmetics from the catalog. The server validates every returned product ID against the retrieved catalog before responding.
- Add a Gemini API key to the backend `.env` as `GEMINI_API_KEY=...`; it is optional at startup, but chat requests return `503` until configured. `GEMINI_CHAT_MODEL` selects the chat model. Never put this key in frontend files or expose it to the browser.
- The local test frontend is `http://localhost:3100`. Allow it in `FRONTEND_URL` and `CORS_ORIGINS`; Socket.IO uses the same origin allowlist. The frontend can be started from the sibling folder with `npm run dev`.
- For a one-click local cosmetics chat login, set `LOCAL_TEST_LOGIN_ENABLED=true` in the development `.env`. The endpoint only accepts loopback connections from a localhost frontend, is rate limited, and is disabled in production. It creates/reuses the dedicated `local-cosmetics-user@shobnow.test` customer; do not enable this in a deployed environment.
- After OAuth sign-in, the frontend exchanges the one-time OAuth code for the backend access token, then connects to the authenticated `/realtime` namespace. Chat text, optional photo, and conversation operations use Socket.IO; the backend checks the JWT at connection time and scopes every conversation to that user.
- Socket events: client emits `cosmetics:chat:greeting`, `cosmetics:chat:sessions:list`, `cosmetics:chat:sessions:get` with `{sessionId}`, `cosmetics:chat:sessions:delete` with `{sessionId}`, and `cosmetics:chat:send` with `{requestId, message, sessionId?, age?, skinType?, photo?, photoMimeType?, photoConsent?}`. Chat response/error events are `cosmetics:chat:result` and `cosmetics:chat:error` and include the `requestId`.
- Photo processing requires explicit user consent and `AI_PRIVATE_PROCESSING_CONFIRMED=true`. It is sent to Gemini for that request and is not persisted by the application. Set this flag only after reviewing the provider's data-processing terms and informing users.
- Admins must index each active cosmetics product using `POST /api/v1/admin/products/{id}/ai-index` after entering or changing its product details. If embeddings are unavailable, the chat falls back to catalog text matching.
- Product AI's existing authenticated REST chat/session endpoints remain available for API clients; this frontend intentionally uses Socket.IO for chat and session management.

## 📂 Project Structure

```text
.
├── prisma/             # Prisma ORM Configurations
│   ├── generated/      # Auto-generated Prisma Client
│   ├── migrations/     # Database migration history
│   ├── schema/         # Database models/schemas
│   └── seeds/          # Database seeding scripts
│
├── src/                # Application Source Code
│   ├── common/         # Global guards, filters, interceptors, constants, exceptions
│   ├── config/         # App configurations & Environment variable validation
│   ├── modules/        # Feature modules (e.g., Auth, User)
│   ├── shared/         # Shared infrastructure (Redis, Email, Throttler)
│   ├── prisma/         # Prisma NestJS module and service integration
│   └── main.ts         # Application entry point
│
├── docker-compose.yml  # Docker infrastructure config
└── .env.example        # Environment variables template
```

## Social sign-in and account security

The backend supports Google, Facebook, and TikTok OAuth sign-in. Instagram is not configured. Register these exact callback URLs in the provider consoles (replace the host/port with the deployed API origin):

- Google: `http://localhost:4000/api/v1/auth/oauth/google/callback`
- Facebook: `http://localhost:4000/api/v1/auth/oauth/facebook/callback`
- TikTok: `http://localhost:4000/api/v1/auth/oauth/tiktok/callback`

Set each provider's client credentials and callback URL in `.env` using the keys from `.env.example`. Set `API_ORIGIN` to the public API origin and `FRONTEND_URL` to the frontend origin. Never expose provider client secrets in the frontend.

Frontend flow:

1. Navigate the browser to `GET /api/v1/auth/oauth/{google|facebook|tiktok}`.
2. The provider returns to the API, which redirects to `FRONTEND_URL/auth/social/callback?code=...`.
3. Immediately POST `{ "code": "..." }` to `/api/v1/auth/oauth/exchange`; the code expires in 60 seconds and works once. Store the returned app tokens using the frontend's existing secure token handling. Provider access/refresh tokens are not returned or stored.
4. Handle the callback's `error` or `linked` query parameter. Do not treat callback query values as an authenticated session until the exchange endpoint succeeds.

Account settings endpoints:

- `GET /api/v1/auth/security` returns verified-email, password, and connected-provider status.
- If the account has no verified email (common for TikTok's basic profile scope), request a code with `POST /api/v1/auth/email/change/request` using `{ "email": "..." }`, then verify with `POST /api/v1/auth/email/change/verify` using `{ "email": "...", "code": "123456" }`. Both require the user's bearer token.
- To set or reset a password after verifying the email, use the existing `POST /api/v1/auth/forgot-password`, `POST /api/v1/auth/verify-otp` with `type: "PASSWORD_RESET"`, then `POST /api/v1/auth/reset-password` flow.
- To connect a provider while signed in, call `POST /api/v1/auth/oauth/{provider}/link` with a bearer token and navigate to the returned `authorizeUrl`.

Apply the new database migration before starting the backend: `npm run prisma:migrate` (or `npx prisma migrate dev` locally).

## Dynamic admin IP blocking

IP blocks are stored in PostgreSQL and applied by the global request guard. `BLOCKED_IPS` is no longer used; admins do not need to edit `.env` or restart the backend to block an address. Redis shares the current status across backend instances, and the guard checks the database if the cache is unavailable. Block/unblock actions are retained in `ip_block_events`; blocked requests are also captured by the existing error log.

Admin workflow (all endpoints require an ADMIN bearer token):

- Review a visitor's activity: `GET /api/v1/admin/activity-logs?ipAddress=<ip>`.
- Block: `POST /api/v1/admin/ip-blocks` with `{ "ipAddress": "203.0.113.10", "reason": "Repeated fake orders", "expiresAt": "2026-12-01T00:00:00.000Z" }`. Omit `expiresAt` for a permanent block.
- List current blocks: `GET /api/v1/admin/ip-blocks`; add `?includeInactive=true` to see history records too.
- See block/unblock audit: `GET /api/v1/admin/ip-blocks/<record-id>/events`.
- Unblock: `DELETE /api/v1/admin/ip-blocks/<record-id>`.

The admin API prevents blocking the IP used for the current admin request to avoid locking that admin out. This backend supports manual admin decisions from activity records; it does not automatically classify orders as fake.

Apply the database migration before using these routes: `npm run prisma:migrate`.

## Server-issued device identity

The API creates an `HttpOnly` `sn_device` cookie on the first `/api/v1/*` request. The cookie contains a random opaque token; PostgreSQL stores only its SHA-256 hash. API activity records store the linked device record ID alongside the server-observed IP and User-Agent. After registration, password login, OTP verification, or social OAuth, the device is associated with that user. `visitorId` remains a separate frontend-supplied analytics ID and is not used as the device identity.

For a frontend on a different origin, set `CORS_ORIGINS` to the exact frontend and API origins and send API requests with credentials (`fetch(..., { credentials: 'include' })` or Axios `withCredentials: true`). Do not use `Access-Control-Allow-Origin: *` with cookies. Production cookies are Secure and HttpOnly; if frontend and API are genuinely cross-site, set `DEVICE_COOKIE_SAME_SITE=none` and serve both over HTTPS. A same-site deployment can keep `lax`.

Admins can group activity records by the `deviceId` returned in activity logs: `GET /api/v1/admin/activity-logs?deviceId=<device UUID>`. Device ID, IP, and User-Agent are fraud signals, not proof of a person's identity; combine them with verified phone, address, and order outcomes.

Apply the device identity migration before running with database tracking enabled: `npm run prisma:migrate`.

### Database environment settings

The backend and Prisma require only `DATABASE_URL` as the database connection setting. `SHADOW_DATABASE_URL` is omitted; local `prisma migrate dev` creates a temporary shadow database and therefore the PostgreSQL role must have `CREATEDB` permission. The local Docker Postgres service still needs `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, and `POSTGRES_PORT` to initialize/map its container; these are Docker settings, not additional backend connection strings. Keep the credentials and port in `DATABASE_URL` consistent with those values when using the local container.

## Socket.IO real-time events

The Socket.IO namespace is `${API_ORIGIN}/realtime`. Clients connect with the current access token in the Socket.IO handshake (`auth: { token }`). Tokens are verified against the same JWT secret as REST; inactive users and blocked IPs are rejected. The Socket.IO Redis adapter lets authenticated user/admin rooms work across backend instances.

Location is opt-in per socket and is not written to PostgreSQL:

1. A signed-in customer or rider emits `location:share:start`.
2. The mobile app requests native location permission and emits `location:update` with `{ "latitude": 23.8103, "longitude": 90.4125, "accuracy": 12 }` while sharing. Updates faster than one per second are rejected.
3. ADMIN clients emit `admin:location:subscribe` and receive `location:update` / `location:sharing:stopped` events for active shares. Only ADMIN accounts can subscribe.
4. Emit `location:share:stop` when sharing is no longer needed. If the app disconnects, or stops sending, the Redis location expires after 60 seconds.

Each authenticated socket is automatically isolated to its `user:<id>` room. Server modules can send a private realtime event with `RealtimeGateway.notifyUser(userId, eventName, payload)`. Do not send passwords, OTP codes, access tokens, or other secrets through these events.

This repository does not yet have order-to-rider assignment, so the current location share is explicitly started by the signed-in user and visible to authenticated admins who subscribe. Once orders and rider assignment exist, restrict delivery location rooms to the customer and rider assigned to that order.
# Local jewelry try-on demo data

Run `npm run prisma:seed:jewelry-demo` to create or refresh an idempotent,
synthetic `DEMO ONLY - Gold Solitaire Ring` catalog item and its approved,
private reference image. It is active so a signed-in user can select it in the
jewelry try-on tester. The seed does not modify the admin user's password.

For the catalog's `Geometric Bar Stud Earrings` sample, run
`npm run prisma:seed:jewelry-detail-demo` after the catalog has been seeded. It
copies the existing product photo into private storage and registers it as an
approved **demo** try-on reference, so the storefront can show **AI Try Now**.
The command is idempotent and does not run automatically during deployment.

See [docs/AI_TRY_ON.md](docs/AI_TRY_ON.md) for product eligibility, provider and private storage configuration, image retention, admin asset approval, and current feature limitations.
