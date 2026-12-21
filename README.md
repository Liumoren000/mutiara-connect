# Mutiara Connect

[**Open the live portal**](https://mutiara-connect.tieqi23.workers.dev/) · [Construction map](https://mutiara-connect.tieqi23.workers.dev/#map) · [Sign in](https://mutiara-connect.tieqi23.workers.dev/#login) · [Organizer dashboard](https://mutiara-connect.tieqi23.workers.dev/#dashboard) · [Part A prototype](https://liumoren000.github.io/mutiara-connect/)

Mutiara Connect helps Penang residents explore how construction along the Mutiara Line could affect their journeys. A resident can start with a road closure, find a nearby community meeting, reserve a seat and follow up with the organizing team.

> **CMT322 · Web Engineering & Technologies · Universiti Sains Malaysia · Semester 1, 2026/2027**
>
> This is a student simulation. The map shows real streets and approximate neighbourhood centres. Notices, diversions and meetings are fictional. Use sample details only. Feedback stays within the application and never reaches a public authority. For official information, visit [MRT Corp](https://www.mymrt.com.my/projects/lrt-mutiara-line/).

[Accounts and roles](#accounts-and-organizer-access) · [Meeting walkthrough](#run-a-meeting-from-registration-to-reporting) · [Local setup](#run-locally) · [Architecture](#architecture-and-deployment) · [Tests](#verify-the-project)

## Choose an edition

| Edition | What to try | Where records live |
| --- | --- | --- |
| [Part B · Full application](https://mutiara-connect.tieqi23.workers.dev/) | Community information, event registration, QR check-in, committee tasks, reviews and reports | The hosted API stores accounts and records in Cloudflare D1 |
| [Part A · Browser prototype](https://liumoren000.github.io/mutiara-connect/) | Five public modules and a [sample complaint timeline](https://liumoren000.github.io/mutiara-connect/#tracking/MC-2026-DEMO01) | The current browser stores cases in local storage for that site |

Part A works without an account. Its demonstration controls simulate staff replies. Part B uses Mutiara accounts and checks permissions on the server. Each edition keeps its own records.

## Explore the community portal

| Part B page | What you can do |
| --- | --- |
| [Project overview](https://mutiara-connect.tieqi23.workers.dev/#home) | Learn about the line and find information for residents, commuters and businesses. |
| [Work notices](https://mutiara-connect.tieqi23.workers.dev/#updates) | Filter by area, type, date or status. Check diversions, pedestrian routes and shop access. |
| [Construction map](https://mutiara-connect.tieqi23.workers.dev/#map) | Explore George Town, Gelugor, Sungai Nibong and Bayan Lepas. Each marker shows the highest active impact today. |
| [Submit feedback](https://mutiara-connect.tieqi23.workers.dev/#feedback) | Sign in, choose a location and category, review the details and confirm storage. Keep the generated reference. |
| [Track feedback](https://mutiara-connect.tieqi23.workers.dev/#tracking) | Find your case, read dated replies, add a follow-up or download a receipt. |

**Try it without an account.** Open [Bayan Lepas notices](https://mutiara-connect.tieqi23.workers.dev/#updates/bayan), choose a notice and select **View map**. Choose **Find local events** to see meetings in the same neighbourhood. Times and notice dates use Malaysia time (UTC+8).

A case moves from **Submitted** → **Under review** → **In progress** → **Resolved**. An organizer advances the case with each reply. Residents can add information until resolution. Knowing a reference alone does not give access to another member’s case.

## Accounts and organizer access

[Create an account](https://mutiara-connect.tieqi23.workers.dev/#signup) with a fictional name, an email identifier and a unique password of 12–128 characters. Standard registration creates a **Participant**. Your current role appears beside your name.

| Role | Available actions |
| --- | --- |
| Visitor | Browse published notices, maps and [events](https://mutiara-connect.tieqi23.workers.dev/#events). |
| Participant | Register, retrieve [My passes](https://mutiara-connect.tieqi23.workers.dev/#passes), cancel an unused pass before the start and manage personal feedback. |
| Organizer | [Manage events](https://mutiara-connect.tieqi23.workers.dev/#committee), publish notices, respond to cases, [check in attendees](https://mutiara-connect.tieqi23.workers.dev/#checkin), [assign tasks](https://mutiara-connect.tieqi23.workers.dev/#tasks), manage roles and export totals. |
| Reviewer | Score meeting readiness, recommend changes and export [Analytics](https://mutiara-connect.tieqi23.workers.dev/#analytics) without access to the attendee roster. |

**Already an organizer?** Open the [Dashboard](https://mutiara-connect.tieqi23.workers.dev/#dashboard) and sign in with your organizer account. Use [Create notice](https://mutiara-connect.tieqi23.workers.dev/#notice) to save a draft or publish an update. Open [Track feedback](https://mutiara-connect.tieqi23.workers.dev/#tracking) for the feedback queue. If the organizer menu is missing, check the role in [My account](https://mutiara-connect.tieqi23.workers.dev/#account).

**First organizer on a new installation.** Expand **Organizer setup** during registration and enter the private, single-use setup code. Existing organizers sign in normally. There is no shared administrator password.

**Assign a reviewer.** Match the participant’s member code from **My account** in **Manage events → [Manage roles](https://mutiara-connect.tieqi23.workers.dev/#team)**. Select **Make reviewer**. The member must sign in again. This screen switches between Participant and Reviewer roles only.

### Organizer dashboard and activity

- [Dashboard](https://mutiara-connect.tieqi23.workers.dev/#dashboard) lists upcoming meetings, unresolved cases and overdue tasks. Compare booked seats against capacity and attendance against bookings. The event search updates the upcoming count for the current filters.
- [Members](https://mutiara-connect.tieqi23.workers.dev/#team) supports name, member code, role and access filters. Organizers can pause, restore or sign out a participant or reviewer without deleting records. Organizer accounts are protected.
- [Activity log](https://mutiara-connect.tieqi23.workers.dev/#audit) shows the last 100 successful actions recorded since the upgrade. Search by actor, member code or reference and filter by action. The log omits passwords, QR codes and feedback text.

## Run a meeting from registration to reporting

Use a local installation for practice. Sign in with a separate browser profile or device for each role. Tabs in one browser profile share a session.

1. **Organizer** — Create a future meeting, set capacity to two, select **Rehearsal · any time** for a practice run and choose **Open**. Add a task such as “Mark the accessible entrance” with an owner and due date.
2. **Participant** — Register once. Reload **My passes**, open the booking and select **Save QR image**.
3. **Organizer** — Select the same meeting in **QR check-in**. Scan the pass, upload the image or enter the code, then select **Verify pass**. Check the participant name and meeting before clicking **Confirm check-in**. A second attempt must leave the count at one.
4. **Organizer** — Move the task to **Done** and reload the board to confirm the update persists.
5. **Reviewer** — Choose **Review event** in **Analytics**, submit a score of 4/5 and a recommendation, then export CSV and PDF.

For a fresh meeting with only those actions, both exports should show **1 registration, 1 check-in, 100% attendance, 1 of 1 tasks complete and 4/5 readiness**. Attendance uses registrations as the denominator. Readiness is the average reviewer score. The exports omit attendee names and pass codes.

## Run locally

Use **Node.js 24** with npm. The application needs no package installation. Start from a fresh checkout.

```sh
git clone https://github.com/Liumoren000/mutiara-connect.git
cd mutiara-connect
npm --prefix part-b start
```

Open **[http://127.0.0.1:4173/](http://127.0.0.1:4173/)** exactly. The local server checks the host name. It applies SQL migrations and saves data in `part-b/community.sqlite`. Until the first organizer registers, the terminal prints a local setup code that changes on restart. Keep this server on loopback and keep the code private.

To run Part A alongside it, open another terminal at the repository root and use Python 3.

```sh
python3 -m http.server 4174 --bind 127.0.0.1 --directory dist
```

Open [http://127.0.0.1:4174/](http://127.0.0.1:4174/). The street map in both editions requires internet access.

## Architecture and deployment

```mermaid
flowchart TD
    Browser["Browser"] -->|HTTPS| Worker["Cloudflare Worker · Web interface"]
    Worker -->|Allowed API requests| API["Part B application service"]
    API -->|Accounts and records| DB[("Cloudflare D1")]
    Browser -->|Tile requests| OSM["OpenStreetMap"]
```

The public Worker serves the interface and forwards approved API paths to the existing application service. **Keep that service running.** Deploying the Worker alone does not provision the API or database. The local adapter runs the same application logic against a separate SQLite database.

| Source | Responsibility |
| --- | --- |
| [dist/](dist/) · [tests/](tests/) | Part A static site, application rules and view tests |
| [part-b/web/](part-b/web/) · [part-b/shared/](part-b/shared/) | Browser views, maps, routing, QR tools and exports |
| [part-b/server/](part-b/server/) · [part-b/drizzle/](part-b/drizzle/) | HTTP handlers, accounts, sessions, business rules and ordered SQL migrations |
| [cloudflare/](cloudflare/) | Public asset build and API forwarding |
| [.github/workflows/](.github/workflows/) | GitHub Pages deployment and Part B checks |

- [Part A workflow](.github/workflows/pages.yml) tests and publishes the root `dist/` folder to GitHub Pages on matching pushes to `main`.
- [Part B workflow](.github/workflows/part-b.yml) checks browser scripts, tests the service and verifies the Worker build. Publishing is a separate step. See the [API and database guide](part-b/README.md) and [Cloudflare deployment guide](cloudflare/README.md).

### Sessions and data protection

The hosted service uses a session cookie with `Secure`, `HttpOnly` and `SameSite=Lax`. Sessions expire after **30 idle minutes** or **8 hours total**. Logout invalidates the current session. Changing a password revokes all sessions for that account.

The API checks roles and record ownership, validates inputs, binds SQL parameters and checks CSRF tokens on authenticated writes. Hosted password verification uses salted PBKDF2 and a separate server secret. Keep deployment secrets, SQLite files, setup codes and QR passes out of Git.

In **My account**, enter your current password and generate a single-use recovery code. Store it privately. **Forgot password?** requires both the account email and the saved code. Generating another code or changing the password invalidates the previous code. Email verification is optional and needs an email provider. The portal does not send reset links.

Ordinary meetings accept check-ins from 30 minutes before until two hours after the start in Malaysia time. Only explicitly marked rehearsal meetings allow early practice. Pass verification lasts two minutes. Changing the meeting, replacing an image or cancelling the picker clears the previous selection. Rejected scans do not increase attendance.

## Verify the project

Run these commands from the repository root. The Worker tests run from `part-b/` because the application build reads files relative to the working directory.

```sh
node --test tests/core.cjs tests/views.cjs
(
  cd part-b &&
  npm test &&
  node --test ../cloudflare/worker.test.mjs
)
node cloudflare/build-dashboard.mjs
```

The 54 automated tests cover Part A rules and views (19), the Part B service and QR handling (31), and Worker routing and access checks (4). The final command builds `cloudflare/dist/worker.mjs` locally. It does not deploy anything.

For a device check, allow camera access and scan a pass shown on a second screen. Use a different unused pass to check the system image picker. Record user acceptance observations separately from automated results.

## Credits

The maps use [Leaflet](https://leafletjs.com/) and [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The QR tools use a Project Nayuki encoder adapted from `@rc-component/qrcode` and the [jsQR](https://github.com/cozmo/jsQR) decoder. See the bundled [MIT](part-b/web/vendor/LICENSE) and [Apache 2.0](part-b/web/vendor/COPYING) licences.
