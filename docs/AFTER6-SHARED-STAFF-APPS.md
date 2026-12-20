# AFTER 6 shared staff apps

Android phones/tablets and the Windows x64 client use one configured HTTPS POS origin, not a new database per device. The installable web app can use the same origin. Do not distribute the legacy training URL as the POS. Menu pricing remains test-only until the owner confirms it.

Android identifier: `in.theliquidlounge.after6pos`. The release signing identity must be chosen before distributing a production release. Use `npm ci`, `npx cap sync android`, and the Android Gradle wrapper. `node --test mobile/test/after6-connect.test.mjs` covers setup routing and refusing plaintext/local URLs. The Windows client uses an isolated After6POS user profile. The native `windows/msix/Launcher/Launcher.csproj` can be published as a self-contained Windows x64 app; WebView2 is required. Do not distribute an unsigned MSIX as a signed installer. The old server-payload Windows package is not the shared client.

The Cloudflare training Worker has no persistent POS backend. The current NestJS/Prisma production application expects PostgreSQL. Do not put operational data on ephemeral Cloudflare Container storage or replace the SQL provider without transaction and migration verification. A private Cloudflare Tunnel can be used only with an approved always-running origin; switching to an off-PC, Cloudflare-only setup requires proving durable database/storage first. Keep the After 6 origin separate from FinCo.

## Go-live gates
- Staff HTTPS host reachable from independent internet; no public signup or demo credentials. One production restaurant/branch and verified staff roles. If an edge sign-in is used, check native WebView sign-in before rollout; connector probes cannot silently bypass it.
- Separate, durable production database; back up and restore a synthetic shift before migrating approved operational settings. Never promote the demo database or its credentials.
- Verify simultaneous use on a physical Android phone, tablet and Windows: order from phone, station ticket on tablet, checkout on Windows. Check retry/reconnect, socket updates, no duplicate bill, and correct saved totals. Real payments and physical printer are a separate acceptance check.
- Only enable public reservations after an actual HTTPS booking request appears in POS and the contact privacy and staffing settings have been reviewed.
