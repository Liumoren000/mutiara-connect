# Mutiara Connect | Community events

[Public HTTPS portal](https://mutiara-connect.tieqi23.workers.dev/) · CMT322, Semester 1 2026/2027

This is a teaching simulation for the Mutiara Line community liaison team. The events, venues, notices and concerns are fictional. Users should enter sample concerns only. No report goes to an authority.

## Run locally

Use Node.js 24 and run the following from the Part B source folder. No package download is needed.

```sh
npm test
npm start
```

Open http://127.0.0.1:4173/ exactly. Use Create account. Local organizers enter the one-time code printed in the terminal on first launch under Organizer setup. A restart before activation generates a new local code. Ordinary registration needs no code. Never expose this adapter through a tunnel or deploy it as a public server. Its SQLite database is local to this folder. It applies missing migrations on startup and keeps records across restarts.

The [Cloudflare Worker](../cloudflare/README.md) serves the public interface and forwards API requests to the existing Part B service. Use your usual Mutiara account on the new host. The first visit requires a fresh sign-in.

## Live demonstration

1. Visit the public portal. Users create a Mutiara account with a name, email and unique password of 12–128 characters. Use a fictional email identifier for rehearsal. In the organizer’s first registration only, expand Organizer setup and enter the separately delivered, single-use code. The hosted secret OWNER_SETUP_DIGEST holds its SHA-256 digest. All regular sign-ups start as participants. Use separate profiles/devices for the three roles.
2. Ask the reviewer to sign in once and tell the organizer the member code displayed in the header. Under Manage events, choose Manage roles. Match the code and assign Reviewer. This invalidates prior sessions. The reviewer signs in again.
3. The organizer creates a future event and opens registration. Visitors can browse by neighbourhood, format or search. Choose a meeting, sign in, register, refresh My passes and save the QR image. A member can cancel before the meeting if the pass was unused.
4. The organizer selects that meeting under QR check-in. Use the camera, upload the QR image or enter the code. Select **Verify pass**, match the participant and meeting, then **Confirm check-in** within two minutes. Repeat to demonstrate duplicate rejection. Normal meetings accept attendance from 30 minutes before to two hours after the scheduled start. Set the meeting window to **Rehearsal · any time** for a classroom exercise.
5. Assign a task, change its column and reload. A reviewer opens the meeting, scores readiness and leaves a recommendation. Use Analytics to compare registration and attendance, then export CSV and PDF.
6. A member submits sample feedback from a map area. The organizer finds the reference in Track feedback and adds a response. A member can follow up until resolution.
7. In Work notices, an organizer can create a draft, then open its details and choose Edit notice to publish or withdraw it. Reload the public map to see the highest active impact for each area. Schedules use inclusive Malaysia dates. The five fictional notices are seeded once per database.
8. Sign out after use. A server-side session expires after 30 idle minutes or eight hours total. Refresh a protected view to demonstrate invalidation.

## Architecture and deployment

- `web/` contains browser views, hash routing, CSV and PDF generation, and the QR scanner. `shared/` contains Part A map, area definitions and base styles.
- `server/http.mjs` handles transport, HTTPS and request policies. `server/session.mjs` manages sessions. `server/accounts.mjs` handles salted password verification, registration, password changes and throttling. `server/actions.mjs` validates and persists changes. `server/store.mjs` provides initial scenarios and role-filtered reads.
- `drizzle/0000_community.sql` defines nine SQLite tables with relational constraints. 0001_accounts.sql adds credentials and throttling. 0002_notices.sql adds versioned construction notices. 0003_operations.sql adds the meeting rehearsal flag, access and recovery settings, and a searchable activity log. D1 is bound as DB. Apply future changes in new, ordered migrations.
- `node build.mjs` packages the same application code into a Worker ES module with an explicit asset list. The Node adapter, local database, tests, credentials and report are excluded from the Worker. The server authenticates its own accounts. Set OWNER_SETUP_DIGEST to the SHA-256 hex digest of an independently generated high-entropy one-time code on a new deployment. Keep its plaintext out of version control. Set PASSWORD_PEPPER to a separate random 256-bit secret before enabling registration. Retain this secret across releases. The server applies HMAC-SHA-256 to each salted PBKDF2 result before database storage. Hosted Web Crypto uses 100,000 iterations. Local-only development uses 600,000 and a separate SQLite file without the hosted pepper. No external identity account is needed.
- `tests/system.test.mjs` exercises the real Worker code against the local SQLite adapter and a loopback HTTP server. These checks use synthetic identities and a controlled clock. The old GitHub Pages site remains the Part A static prototype.
- The GitHub copy has a portable manifest template in `hosting.example.json`. It contains no live Site identifier. Make a copy at `.openai/hosting.json` with your own Site ID for publishing. Local builds need no Site identity.

## API

GET /api/state returns role-filtered records. GET /api/analytics is limited to reviewers and organizers. POST endpoints under /api/ accept JSON. The browser includes the same-origin check header and a session-specific anti-CSRF token for authenticated changes.

| Operations | Required access |
| --- | --- |
| signup, login, logout, password | Account registration and login are public. Password change and logout require a session |
| recovery-code, verify-email | Signed-in account owner. Email delivery requires configuration |
| recover | Account email and valid single-use code |
| register, cancel, concern, follow | Signed-in member, with ownership checks |
| event, notice, task, task-status, checkin, role, respond | Organizer |
| review | Reviewer |

Access to published events and the map is public. The organizer sees a roster without raw pass tokens. A reviewer can export totals and see their own notes. Feedback and registration data do not migrate from the Part A browser store.

## Operations and recovery

Organizers can open **Dashboard**, **Members** and **Activity log**. A pause blocks login, preserves history and signs the member out. A reviewer sees attendance charts and aggregate exports without the member list. The log is restricted to organizers and returns the latest 100 actions. A scan preview reads the ticket without checking anyone in. Confirmation is tied to the session, ticket, event version and verification time.

Generate a single-use code under **My account** before signing out. **Forgot password?** accepts this code and the email identifier. Password changes revoke sessions and invalidate recovery codes. The database stores a digest of the code. Without a code this flow cannot reset a lost password.

To enable optional email verification, provision RESEND_API_KEY and MAIL_FROM on the backend, authorize the sender and permit delivery to the Resend API. Request a code from **My account**. Codes expire after ten minutes. Automated delivery tests use a mock inbox. With no provider the portal states that the identifier is unverified.

An optional one-time classroom setup reads CLASSROOM_SETUP from the server secret store. It can add a fictional participant, a reviewer and a two-seat rehearsal with one task. It cannot create an organizer. Remove the secret and redeploy after initialization. Ordinary installations need no classroom secret.

## Credits

Uses the Leaflet 1.9.4 map and OpenStreetMap contributors' tiles, the MIT QR encoder from Project Nayuki adapted from @rc-component/qrcode 2.0.0, and the Apache 2.0 [jsQR 1.4.0](https://github.com/cozmo/jsQR) fallback. Licences are in web/vendor. Verification includes QR samples that previously failed at specific scales. The camera requires user permission. Email verification is optional. Forgotten passwords require a previously saved recovery code. My account supports changing a known password and revokes all existing sessions. The reference project page is https://laluanmutiara.mymrt.com.my/lrt-mutiara-line/.

OpenAI ChatGPT and Codex assisted with design, implementation, testing, documentation and sample content. Independent team review and acceptance remain necessary.
