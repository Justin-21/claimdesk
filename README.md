# Claimdesk

Claimdesk is a multi-tenant insurance claims platform built with React, TypeScript, Express and MongoDB. It ships with fictional data for three insurers, 22 users, 15 products with published forms and workflows, and 105 claims.

## Run locally

With Docker and Docker Compose installed, run one command from the repository:

```sh
docker compose up --build
```

Open http://localhost:5173. The API starts after MongoDB is healthy and the demo seeder has run. Seed records have deterministic IDs, so restarting the API preserves changes made during a demo. Keep the services on localhost for local development.

### Native setup and MongoDB

Use Node.js 24 with npm and a running MongoDB instance. From the project root, copy the example and install both the frontend and backend dependencies:

```sh
cp .env.example .env
npm ci
```

Set `MONGO_URL` in the root `.env` file. For MongoDB on your computer, use:

```dotenv
MONGO_URL=mongodb://127.0.0.1:27017
MONGO_DB=claimdesk
PORT=3001
```

For MongoDB Atlas, paste your cluster's driver connection string as `MONGO_URL`. Use a database user with read and write access to the database named by `MONGO_DB`, and allow your machine's IP in Atlas network access. Keep the connection string in `.env`, which Git ignores. Express and the seeder use this string on the server.

```sh
npm run seed
npm run dev
```

Run `npm run web` in a second terminal and open http://localhost:5173. The API and seeder load `.env` automatically. Environment variables you export in the terminal take precedence. If you change `PORT`, Vite uses the new port automatically. Set `API_TARGET` when the API runs on a different host.

## Demo sign-ins

All seed accounts use the fictional demo password `ClaimdeskDemo!` unless you set `DEMO_PASSWORD` before the first seed. The login screen can fill in the default accounts.

| Role | Email | Main actions |
| --- | --- | --- |
| Super Admin | super@demo.example | View the platform’s organizations |
| Organization Admin | admin@aster.example | Configure and publish products, forms and workflows |
| Claims Officer | officer@aster.example | Review intake, verify files, request information and forward claims |
| Reviewer | reviewer@aster.example | Review assigned stages, approve, reject or request information |
| Reviewer (senior) | reviewer2@aster.example | Complete stages restricted to senior reviewers |
| Customer | customer@aster.example | Submit claims with evidence and track progress |

Use `customer2@aster.example` to test claim ownership. Replace `aster.example` with `juniper.example` or `slate.example` for equivalents in the other tenants.

## Verify the versioning scenario

1. As an Aster customer, create a Vehicle claim, fill in the incident date, type and reference, and request ₹5,000. Add a small PDF, PNG or JPEG using the label **Proof of loss**. Submit and note the claim ID and version.
2. As the Aster admin, open **Products → Vehicle**. Rename a form label and an intake stage, then publish the version.
3. As an Aster officer, find the original claim and verify that it still displays the original field and stage labels. Forward it to Coverage review.
4. As an Aster reviewer, open the same claim and approve it. The customer sees the decision in **Notifications**.
5. Create a second Vehicle claim and confirm that it displays the new version. Submit a claim above ₹10,000 to exercise the conditional Itemized estimate requirement and High-value review stage.

## Architecture

- **React and Vite.** The form builder writes JSON field definitions, including repeatable sections and calculated inputs. The customer renderer consumes the saved definitions. The shared evaluator controls visibility, required fields and validation on the client and server.
- **Express and MongoDB.** Opaque session tokens are stored as digests with expiration, and passwords use salted scrypt. API routes derive their organization scope from the authenticated account. Customer queries add an ownership filter. The Super Admin manages the organization directory independently of tenant claim access.
- **Versioning.** A product stores an editable draft, the latest published definition and a publication number. Form and workflow publish as one snapshot. First submission validates the version viewed by the customer and atomically pins the definition and route on the claim. A returned claim is revalidated against the pinned version and restarts review to prevent edits from bypassing a stage.
- **Workflow.** Stages run in configured order and can be included by matching claim facts against structured rules. Stage roles determine who can decide. A timed task scans overdue pending claims and reassigns stages with an escalation role. Revision checks coordinate decisions, escalations and edits. A single claim update commits the change and its audit event together.
- **Evidence and reports.** File bytes live in a separate MongoDB collection. The download route checks claim scope and evidence membership. The API accepts PDF, PNG and JPEG signatures up to 5 MB. Reports aggregate filtered claim data server-side. Approval rate uses decided claims as its denominator, and processing time runs from first submission to final decision.

### Backend layout

- `src/server.ts` connects MongoDB, creates indexes, starts the escalation job and listens for requests.
- `src/app.ts` mounts the Express routers, applies role gates and handles errors.
- `src/routes/` contains separate handlers for sessions, products, claims, evidence and reports.
- `src/auth.ts` authenticates bearer tokens and applies role permissions. `src/services/claims.ts` handles tenant-scoped lookups, version snapshots, and revision-checked updates. `src/services/workflow.ts` handles decisions and escalation.
- `src/domain.ts` contains the shared form evaluator and workflow rules. `src/config.ts` loads settings, and `src/store.ts` sets up MongoDB collections and indexes.

## Tests

```sh
npm test
npm run build
TEST_MONGO_URL=mongodb://127.0.0.1:27017 npm test
```

The first command runs unit tests. Setting `TEST_MONGO_URL` also runs the HTTP integration suite against a fresh, temporary database. It seeds fake data, starts a separate API on port 33119, checks tenant and owner isolation, role enforcement, document bytes and access, backend validation, routing, version pinning and stale decisions, then removes the temporary database. It publishes a new version with two claims in review, rejects a stale draft submission, and checks that competing reviewers can record only one final decision. Use `TEST_API_PORT` if that port is occupied.

With Docker Compose running, use `docker compose run --rm -e TEST_MONGO_URL=mongodb://mongo:27017 api npm test`.

GitHub Actions builds and starts a fresh Docker Compose deployment, signs in through the frontend proxy with a seeded account, and runs the production build and MongoDB integration suite.

## Decisions

- Forms reference earlier fields, making evaluation order explicit and preventing dependency cycles. Conditions use equality, numeric comparison and presence checks. Calculations sum earlier numeric fields. The rule engine evaluates a fixed set of operators without running code from a definition.
- Product versions publish together so a claim can pin a consistent form and workflow. Historical definitions are kept with submitted claims. Review queues assign work by role, with in-app notifications for assignments and customer outcomes. Senior reviewers are a subset of the Reviewer role. Stages can require verified evidence before a claim advances.
- Deadlines come from the active stage. Escalation changes the assigned role once for that stage. Approval is sequential. Parallel stages, outbound delivery, PDF export and integrations are outside the demo scope.
- File signatures provide basic format checks for the demo. The application is configured for local development and uses fictional credentials and evidence.
