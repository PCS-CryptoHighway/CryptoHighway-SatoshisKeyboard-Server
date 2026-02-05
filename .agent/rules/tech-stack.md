---
trigger: always_on
---

---

### 5. TECHNOLOGY STACK & TOOLING (IMMUTABLE CONTEXT)

You do not need to check `package.json`. The project strictly adheres to this stack:

**CORE RUNTIME:**

- **Runtime:** Node.js (via `ts-node-dev` in dev).
- **Language:** TypeScript v5.8 (Strict typing enforced).
- **Framework:** Express.js v5.1 (Native async/await support enabled - no need for `express-async-errors`).

**DATA LAYER:**

- **ORM:** Prisma v6.11.
- **Database:** PostgreSQL (implied by Prisma usage).
- **Caching/Queue:** Redis v5.6 (Powered by `redis` client).
- **Schema Management:** `prisma migrate` for schema changes.

**ASYNC & BACKGROUND:**

- **Queue Engine:** BullMQ v5.63.
- **Scheduling:** `node-cron` & `cron-parser` (for cron jobs outside BullMQ).

**REAL-TIME & NETWORK:**

- **WebSockets:** `socket.io` v4.8 (Primary) & `ws` v8.18.
- **HTTP Client:** `axios` v1.12.
- **Blockchain/Crypto:**
  - `@binance/spot` (Exchange integration).
  - `bs58` (Base58 encoding/decoding).
  - `tweetnacl` (Crypto signing/encryption).

**VALIDATION & SECURITY:**

- **Validation:** Zod v3.25 (Used for API Inputs & Job Payloads).
- **Content Filter:** `leo-profanity`.
- **Auth/Push:** `firebase-admin` v13.4.

**LOGGING & DOCS:**

- **Logger:** Winston + `winston-daily-rotate-file`.
- **API Docs:** Swagger (`swagger-jsdoc` + `swagger-ui-express`).

**TESTING:**

- **Runner:** Jest v30.
- **Integration:** Supertest.
- **Environment:** `dotenv` with `.env.test`.

**DEVELOPMENT COMMANDS (CONTEXT):**

- **Dev:** `npm run dev` (Runs API + Worker concurrently).
- **Build:** `npm run build` (TSC compilation).
- **Test:** `npm run test` (Resets DB -> Migrates -> Runs Tests).
