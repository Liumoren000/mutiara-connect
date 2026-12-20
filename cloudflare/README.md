# Mutiara Connect on workers.dev

[Open Mutiara Connect](https://mutiara-connect.tieqi23.workers.dev/) · [Construction map](https://mutiara-connect.tieqi23.workers.dev/#map)

The public deployment bundles the Part B front end into a single Worker. The browser uses only relative paths for application requests. A fixed list of API paths connects to the original service, which retains the account verifiers, password secret, session store and all project records. Keep that service running. This deployment creates no new database.

## Reproduce the dashboard deployment

From the repository root, run `node cloudflare/build-dashboard.mjs` using Node 24. This builds and verifies the public files and combines them with the API handler in `cloudflare/dist/worker.mjs`. For a manual update, paste that file into the Cloudflare editor for `mutiara-connect` and deploy. Keep the generated script on the server. GitHub checks changes but does not publish this Worker automatically.

## Alternative deployment using Workers Static Assets

Use Node 24. From the repository root, check the application and Worker before publishing.

```sh
cd part-b
npm test
node --test ../cloudflare/worker.test.mjs
cd ../cloudflare
npx wrangler@4 deploy --dry-run
npx wrangler@4 login
npx wrangler@4 deploy
```

For a first deployment, register a free workers.dev subdomain when prompted. Confirm the target account and check for an existing Worker of the same name before deploying. In Cloudflare Workers Builds, select this repository and branch, use `cloudflare` as the root directory with the full repository checked out and use `npx wrangler@4 deploy` as the deploy command. The Wrangler build step copies only browser assets from the adjacent Part B directory. Keep API credentials, database files and organizer activation material out of Git and out of the asset directory.

## Verification

1. Open the HTTPS URL printed after deployment. Check the events list and the map at `/#map`. A GET to `/api/state` should serve JSON and return no private records for guests.
2. Sign in with your existing Mutiara account. The new host requires its own login. Check My passes and Track feedback for the same records. Sign out and verify that private pages request sign-in again.
3. For subsequent changes publish compatible API changes on the original service and redeploy the Worker when browser files or the API list change. If the new host is unavailable, the old host remains usable.

The Worker checks the browser origin before forwarding a write. The original server validates session tokens, roles, CSRF and field constraints. Only the Mutiara host-only session cookie crosses this boundary. API responses are private and uncached. Requests from the Worker may share a source address at the original service, so its IP-based sign-in limit can be shared across visitors. The separate per-account limit stays in effect.
