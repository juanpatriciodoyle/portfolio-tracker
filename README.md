<p align="center"><img src="docs/banner.svg" alt="Portfolio Tracker" width="100%"></p>

<p align="center">
  <img alt="React" src="https://img.shields.io/badge/React-8B5CF6?style=for-the-badge&logo=react&logoColor=white">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-22D3EE?style=for-the-badge&logo=typescript&logoColor=08323A">
  <img alt="PostgreSQL" src="https://img.shields.io/badge/Postgres_16-FF4DA6?style=for-the-badge&logo=postgresql&logoColor=white">
  <img alt="Docker" src="https://img.shields.io/badge/Docker-B6F36B?style=for-the-badge&logo=docker&logoColor=08323A">
</p>

> **Your money, your numbers, no noise.** What it is worth, what it has earned, and whether your income can carry the life you want. Runs on one small always-on machine, with no hosting bill.
>
> **Sign in with Google, or try the demo in one click.** Passkeys are optional. There are no passwords.

## What you get

| | |
|---|---|
| 📈 **Honest numbers** | *Total value* and *Total profit*, plus one plain sentence on what drove the profit, before and after inflation. |
| 🧾 **A ledger you can trust** | A buy counts as money you put in, a sale adds to cash, and `value - money put in = profit` always holds. Edit or delete any transaction and the whole ledger is re-checked. |
| 🕰️ **Real history only** | A daily snapshot draws the value line. Nothing is replayed or guessed, so a period shows up only once there is data behind it. |
| 🏠 **Life context** | Homes, income, bills read from PDFs, a "second salary" target, and where you stand against public statistics (Eurostat, World Bank, INDEC). |
| 🌎 **EN + ES** | One glossary, enforced by a test. |

## How it fits together

```mermaid
flowchart LR
  U([You]) --> W["React app<br/>(nginx)"]
  W -- "/api" --> A["Express API"]
  A --> D[("PostgreSQL 16")]
  A -. prices .-> Y["Yahoo Finance"]
  A -. rates + stats .-> E["ECB / Eurostat / World Bank"]
  A -. verify .-> H["hCaptcha + Google"]
  classDef hot fill:#8B5CF6,stroke:#8B5CF6,color:#fff
  classDef pink fill:#FF4DA6,stroke:#FF4DA6,color:#fff
  classDef cyan fill:#22D3EE,stroke:#22D3EE,color:#08323A
  class W hot
  class A pink
  class D cyan
```

Inside the API the code is hexagonal, and the rule is simple: the closer to the middle, the less it knows about the outside world.

```mermaid
flowchart TB
  R["routes<br/>parse HTTP with Zod"] --> S["application<br/>orchestrates through ports"]
  S --> M["domain<br/>pure maths, no clock, no network, no DB"]
  S -. ports .-> I["infrastructure<br/>Prisma, Yahoo, FX, statistics, hCaptcha"]
  classDef core fill:#B6F36B,stroke:#B6F36B,color:#08323A
  class M core
```

Swapping a vendor or the storage means changing one adapter. Financial maths is written test-first. Schemas live once in `apps/api/src/contracts` and are mirrored to the web (`npm run contracts:check`).

## Security and privacy

```mermaid
sequenceDiagram
  participant You
  participant App
  participant API
  You->>App: continue with Google (popup)
  App->>App: invisible human check
  App->>API: Google token + hCaptcha token
  API->>API: rate limit, then hCaptcha, then Google
  API-->>App: session (30 days)
```

- 🤖 **Human check (hCaptcha)** after the Google click (invisible; the demo is never checked), verified on the server. It fails closed and stays off unless both keys are set.
- 🔑 **No passwords.** Google tokens are checked against this app's client id; accounts are found by an HMAC of the email, never the email itself. Passkeys are optional.
- 🔒 **Encrypted data.** Income, homes, bills, goals, transactions, positions, gains and daily readings are sealed with AES-256-GCM. The database keeps readable only whose a row is, its dates and a transaction's kind.
- 👥 **Open or private.** Anyone with a Google account can sign up; or list up to 10 people in `ALLOWED_EMAILS`, and taking someone off ends their open sessions.
- 🗑️ **Delete my account.** One action erases the account and everything in it, on every device. The Privacy page says what is stored, and the Terms say what the service is.
- 🧪 **Throwaway demo.** Every visitor gets a separate account, erased on sign-out and after an hour.
- 🛡️ **Hardened production.** Non-root read-only containers, a database with no route to the internet, strict CSP, limits on every request and on what one account can hold, and age-encrypted daily backups with a tested restore.

## Run it

```bash
cp apps/api/.env.example apps/api/.env      # fill in the values; see the comments
(cd apps/api && npm install && npx prisma generate && npx prisma migrate deploy)
(cd apps/web && npm install)
./dev.sh                                    # Postgres + API :3000 + web :5173
```

**Motion+ token.** The web app uses `motion-plus`, a package from Motion's private registry, so installing it needs a [Motion+ token](https://motion.dev/dashboard/tokens). The token is a secret and never goes in the repository:

- On your machine, save it once in your own npm settings: `npm config set "//api.motion.dev/npm/:_authToken" <token> --location=user`.
- CI reads it from the repository secret `MOTION_TOKEN`.
- The production build reads `MOTION_TOKEN` from `.env.production` and passes it to Docker as a build secret, which needs the `buildx` plugin. No running container gets it.

Tests are hermetic (no network, no database): `npm test` inside `apps/api` or `apps/web`. `npm run test:integration` in `apps/api` uses a disposable Postgres.

## Deploy

`docker compose --env-file .env.production -f docker-compose.prod.yml up -d --build` runs the whole stack (web on nginx, API, database, one-shot migrations, backups). Designed for a Raspberry Pi 4/5 behind a tunnel such as Tailscale Funnel. Updates are `git pull` and the same command; data stays in its volume.

Before the first start on Linux, create the backup folder: `mkdir -p backups && sudo chown 1000:1000 backups`.

**Keys and secrets** reach the containers from the environment only (`.env.production`, git-ignored, or your secret manager): never from the repository and never from the database. That includes `PROFILE_ENCRYPTION_KEY`, `USER_HASH_SALT` and `JWT_SECRET`. Keep a copy of the first two away from the server and from the backups: without the key nothing sealed can be read again, portfolios included.

**The demo is open in production** (`ENABLE_DEMO=true`, the compose default) as a live preview, and sign-up is open while `ALLOWED_EMAILS` is empty. Set `CONTACT_EMAIL`: the Privacy and Terms pages show it, and without it they give no way to reach you. Set `TRUST_PROXY=2` behind a tunnel: with 1, every signed-out visitor shares one request limit.

Everything else (rules, endpoints, vocabulary, decisions) lives in [docs/product-notes.md](docs/product-notes.md).

## Licence

The code is public to read, but it is not open source: all rights reserved. See [LICENSE](LICENSE).
