# KYLOOT

**Intelligence, Unified.** A multi-model AI workspace by **Open Star Labs**.

KYLOOT is in development. Authentication is being connected to Appwrite; AI providers and other backend services must be configured and tested before those features are considered live.

## Stack
- Next.js, React, TypeScript
- Tailwind CSS
- Appwrite Cloud for authentication and application data
- Vercel for hosting and preview deployments
- Upstash Redis for shared, server-side chat rate limiting

## Appwrite setup
1. Open the KYLOOT project in Appwrite Cloud.
2. In **Project settings → Platforms**, add a **Web** platform for the exact app hostname (for example, `kyloot-app.vercel.app`). Add localhost only for local development.
3. Copy `.env.example` to `.env.local` for local development.
4. Set `APPWRITE_ENDPOINT` to the project's API endpoint and `APPWRITE_PROJECT_ID` to the project ID.
5. Add those same variables to the Vercel project for the intended preview/production environments.
6. In Appwrite Auth, enable Email/Password and configure email delivery before testing verification and recovery emails.
7. For GitHub sign-in, create an OAuth App in GitHub **Settings → Developer settings → OAuth Apps**. Set its Authorization callback URL to the exact callback URI shown by Appwrite under **Auth → Settings → GitHub**. Paste the GitHub Client ID and Client Secret into the GitHub provider configuration in Appwrite and enable the provider.
8. Add the KYLOOT app hostnames as Appwrite Web platforms. The app callback is handled at `/api/auth/github/callback`; GitHub's OAuth App callback URL must be the exact URL shown by Appwrite, not the KYLOOT app callback URL.

Authentication is proxied through same-origin Next.js route handlers. The Appwrite session secret is stored in an HttpOnly, SameSite=Lax cookie (Secure in production). Never put an Appwrite API key or session secret in client-side code or commit secrets.

## Server environment variables

- `APPWRITE_ENDPOINT=https://fra.cloud.appwrite.io/v1`
- `APPWRITE_PROJECT_ID`: the KYLOOT Appwrite project ID.
- `APPWRITE_API_KEY`: a server-only project API key with only the `sessions.write` scope. The GitHub OAuth callback uses it only to exchange the OAuth token for an Appwrite session.
- `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`: server-only Upstash Redis REST credentials used for atomic per-account chat request limits.
- `CHAT_RATE_LIMIT_PER_MINUTE`: optional per-account limit; defaults to 12 requests per minute and accepts values from 1 to 120.

Configure the Appwrite and Upstash variables in the matching Vercel Preview and Production environments before testing chat. Chat requests fail closed with HTTP 503 when rate limiting is not configured or Redis is unavailable; this prevents the paid model endpoint from running without shared protection. Local development may run without Redis. Never use a `NEXT_PUBLIC_` prefix for these credentials or commit their values.

## Chat endpoint protections

- Requires a valid Appwrite session and obtains the account ID from Appwrite, never from the request body.
- Enforces a shared, atomic Redis fixed-window limit per account.
- Rejects cross-origin requests, oversized request bodies, unsupported message parts, and excessive message lengths.
- Restricts model IDs to the server allowlist and caps generated output at 2,048 tokens.

## Authentication pages
- Sign up / sign in: `/signup`, `/login`
- Password recovery: `/forgot-password`
- Email verification callback: `/verify-email`
- Password reset callback: `/reset-password`

## Development
Requires Node.js 22+ and pnpm.

```bash
pnpm install
pnpm dev
```

Open `http://localhost:3000`.

## Release status
**In development — not a production release.** A GitHub commit or Vercel preview does not mean email delivery, AI provider connectivity, billing, or production security checks have passed.

© Open Star Labs

## Conversation persistence (preview implementation)

The authenticated chat and history routes use the Appwrite `conversations` and `messages` tables in `kyloot_core`. Every row is created with read, update, and delete permissions for its owning Appwrite user only. Server routes resolve the owner from the HttpOnly Appwrite session and verify conversation ownership before reading, saving, or deleting messages.

Before testing this feature, configure the Appwrite table permissions for both `conversations` and `messages`:
- Keep Row Security enabled.
- Grant table-level `create("users")` so signed-in users can create rows.
- Do not grant table-level read, update, or delete access.
- Keep per-row read/update/delete permissions restricted to the owner; the app assigns these when creating each row.

The current Appwrite table-level permission arrays are empty, so conversation creation will return HTTP 503 until the create permission is configured. This change does not modify Appwrite settings. The chat endpoint also continues to require the server-side Upstash Redis settings described above. File upload and attachment handling are not included in this preview implementation yet.
