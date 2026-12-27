# KYLOOT

**Intelligence, Unified.** A multi-model AI workspace by **Open Star Labs**.

KYLOOT is in development. Authentication, storage, and the Gemini preview are implemented in the app, but each external provider and production workflow must be configured and tested before it is considered live.

## Stack
- Next.js, React, TypeScript
- Tailwind CSS
- Appwrite Cloud for authentication and application data
- Vercel for hosting and preview deployments
- Upstash Redis for shared, server-side chat rate limiting

## Appwrite setup
1. Open the KYLOOT project in Appwrite Cloud.
2. In **Project settings → Platforms**, add a **Web** platform for the exact app hostname. Add localhost only for local development.
3. Copy `.env.example` to `.env.local` for local development.
4. Set `APPWRITE_ENDPOINT` to the project's regional API endpoint and `APPWRITE_PROJECT_ID` to the project ID.
5. Add those same variables to the Vercel project for the intended Preview and Production environments.
6. In Appwrite Auth, enable Email/Password and configure email delivery before testing verification and recovery emails.
7. For GitHub sign-in, create an OAuth App in GitHub **Settings → Developer settings → OAuth Apps**. Set its Authorization callback URL to the exact callback URI shown by Appwrite under **Auth → Settings → GitHub**. Configure the GitHub Client ID and Client Secret in Appwrite and enable the provider.
8. Add the KYLOOT app hostnames as Appwrite Web platforms. The app callback is handled at `/api/auth/github/callback`; GitHub's OAuth App callback URL must be the exact URL shown by Appwrite, not the KYLOOT app callback URL.

Authentication is proxied through same-origin Next.js route handlers. The Appwrite session secret is stored in an HttpOnly, SameSite=Lax cookie (Secure in production). Never put an Appwrite API key or session secret in client-side code or commit secrets.

## Server environment variables

- `APPWRITE_ENDPOINT=https://fra.cloud.appwrite.io/v1`
- `APPWRITE_PROJECT_ID`: the KYLOOT Appwrite project ID.
- `APPWRITE_API_KEY`: server-only project API key with only the `sessions.write` scope, used for OAuth session exchange.
- `GEMINI_API_KEY`: server-only Gemini API key used by the current chat and voice preview.
- `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`: server-only Upstash Redis REST credentials used for atomic per-account chat request limits.
- `CHAT_RATE_LIMIT_PER_MINUTE`: optional per-account limit; defaults to 12 requests per minute and accepts values from 1 to 120.

Configure the required variables in the matching Vercel Preview environment before testing. Chat and voice fail closed with HTTP 503 when rate limiting is not configured or Redis is unavailable. Never use a `NEXT_PUBLIC_` prefix for credentials or commit their values.

## Chat endpoint protections

- Requires a valid Appwrite session and obtains the account ID from Appwrite, never from the request body.
- Enforces a shared, atomic Redis fixed-window limit per account.
- Rejects cross-origin requests, oversized request bodies, unsupported message parts, and excessive message lengths.
- Restricts model IDs to the currently enabled Gemini model and caps generated output at 2,048 tokens.
- Saves user and assistant messages after a non-empty Gemini response has been received, avoiding user-only history entries when the provider is unavailable before generation.

## File storage and attachments

- Uploads require an authenticated Appwrite session and same-origin request.
- The upload route enforces a streaming multipart request-size limit as well as a 4 MB file limit.
- Allowed stored formats: PDF, TXT, MD, CSV, DOCX, XLSX, PNG, JPG, and WebP.
- Appwrite bucket file security is enabled. Each uploaded file receives read, update, and delete permissions for its owning Appwrite user only.
- File downloads and deletes are authenticated and checked by Appwrite file permissions.
- Image attachments (PNG/JPG/WebP) can be sent to Gemini vision, with up to four images and an 8 MB combined image limit.
- Other document formats are stored for later use but are not yet parsed or sent to the model.

## Conversation persistence

The authenticated chat and history routes use the Appwrite `conversations` and `messages` tables in `kyloot_core`. Both tables have Row Security enabled and table-level `create("users")` permission only. Read, update, and delete permissions are assigned per row to its owner. The server resolves the owner from the HttpOnly Appwrite session and verifies conversation ownership before reading, saving, or deleting messages.

The `messages.file_ids` array column stores attachment references for history restoration. Favorites, agents, and usage-events tables are provisioned but are not yet enabled for user writes or represented as complete, tested product features.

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

**In development — not a production release.** A successful GitHub commit or Vercel Preview build does not prove that email delivery, AI provider connectivity, billing, OAuth, or production security checks have passed.

© Open Star Labs
