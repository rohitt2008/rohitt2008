# Security, reliability and operating limits

The public playground uses synthetic inputs. Never enter personal records or credentials. State stays in memory and in links people explicitly share. A test download sends the bounded workload and schedule in a GET query. Hosting providers can record URLs. **Copy test code** runs locally.

The table maps the twenty review items to controls and limits. The live demo has no account database, payment operation, external API key, user file upload or arbitrary code execution endpoint.

| # | Concern | Control or rationale |
| --- | --- | --- |
| 1 | Frontend keys | No secrets or third-party API calls. Only fixed assets are served. |
| 2 | Authentication and roles | The API has public read-only operations only. It cannot access private resources. Deployment access remains with the hosting account. |
| 3 | SQL injection | The service does not accept or execute SQL. The standalone SQLite runner uses fixed statements and bound integer parameters. |
| 4 | XSS | Links pass through canonical decode and strict types, enums and ranges. Free-form field values are never rendered as HTML. Scripts are same-origin only, with no eval or inline script allowance. |
| 5 | Passwords | No accounts, passwords, sessions or password storage. |
| 6 | CORS | No wildcard or cross-origin grants. Export blocks foreign Origin and cross-site fetch metadata. |
| 7 | Leaked environment files | Git ignores secrets and local database files. The source archive uses a file allowlist. The server cannot serve arbitrary paths. |
| 8 | Abuse | Fixed maximum of five requests, 120-character export query cap, GET/HEAD only and 30 exports per minute per client per isolate. The limiter has a bounded key table. It is best effort and resets on cold start. Configure provider-level quotas for distributed attacks. |
| 9 | IDOR | No user record fetch by identifier. A share link encodes its whole workload and does not grant access to stored data. |
| 10 | Dependency drift | No external npm dependencies. Keep Node 24 patched. Review Actions, the runtime and bundled font on upgrades. |
| 11 | Schema | Per-leg inventory and wallet records have primary keys. The guarded webhook variant has a unique event key. Broken cases are deliberately isolated in memory. |
| 12 | N+1 | No service database round trips. The local SQL test intentionally reads each frame as an oracle and queries one indexed row or event key. |
| 13 | Cache | Static assets have content-derived ETags, fonts have bounded freshness, workload responses use no-store. The solver memoizes within an analysis. |
| 14 | Errors | HTTP errors use safe response bodies and unexpected errors have correlation IDs. Bad share links reset to a valid default. |
| 15 | Monitoring | GET /healthz, structured export/error records, no application logging of query strings or client identifiers. External alerts are not provisioned. |
| 16 | Backups and rollback | No persistent application database. Preserve the Git revision and exported links or tests. Restore a previous known-good build by redeploying its commit. |
| 17 | Missing tests | Run `npm test`. The suite covers the model, SQL behavior, exported programs, malformed workloads, HTTP policy and UI action wiring. |
| 18 | Structure | A pure model, independent SQL runner, browser view, HTTP adapter, build script, CLI and tests have separate files. |
| 19 | Regressions | The included standalone CI template reruns checks on pushes and pull requests. Preserve a failing schedule as a test before fixing its cause. |
| 20 | Debuggability | Step, inspect state and SQL, search for the nearest opposite order and reproduce with `npm run check`. See the debugging guide. |

## Operating procedure

Check `/healthz` after deployment, open a known replay, test an export, and review 4xx, 429 and 5xx counts and latency in provider logs. If 5xx errors rise, identify their correlation IDs and roll back to the last healthy release. A failed assertion in a generated test needs both its replay link and runtime version to reproduce.

For a public rollout at larger scale, add managed rate limiting before the worker, uptime alerts and an owner for incident response. The Node HTTP adapter uses the direct socket address and is intended for local use. The edge handler assumes the provider supplies a trusted CF-Connecting-IP header. Do not rely on client-supplied forwarding headers.

No independent penetration test or production load test is claimed.
