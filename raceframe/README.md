# Raceframe

**How few scheduling changes turn a passing database test into a double booking?**

[Open the playground](https://rohitt2008.github.io/project1/raceframe/) · [Reproduce the race](https://rohitt2008.github.io/project1/raceframe/#v1.seat.1.110-011.unsafe.ABABAB.6) · [Replay the atomic fix](https://rohitt2008.github.io/project1/raceframe/#v1.seat.1.110-011.atomic.ABABAB.6)

![Two valid trips compete for one overlapping leg](docs/overlap.svg)

One passenger wants Bhopal to Agra. Another wants Jhansi to Delhi. The bookings share exactly one leg. If they both check availability before either writes, two people can each get a confirmation for one seat.

Raceframe counts every permitted order in a bounded model, finds a closest schedule with the opposite outcome, and exports the selected order as a standalone Node.js test backed by real SQLite statements.

## A one-minute walkthrough

1. Click **Replay race**. Both requests read an available seat. Inspect step five, then step six.
2. Click **Nearest safe order**. Three adjacent swaps turn `ABABAB` into `AAABBB`. The unsafe code can pass depending on timing.
3. Keep the original order. Try **Recheck**, then **Apply atomic fix**. Open **SQL** to see the write predicate.
4. Configure non-overlapping trips. Both passengers can now book the same inventory on different legs.
5. Export the test. Run `node --test raceframe.test.mjs` with Node.js 24+. The test compares three policy traces, including expected counterexamples.

## Results you can reproduce

| Default two-passenger model | Failing orders | Passing orders |
| --- | ---: | ---: |
| Snapshot check, unguarded write | 18 | 2 |
| Re-read at validation | 12 | 8 |
| Guarded atomic write | 0 | 20 |

The five-request seat preset has **168,168,000** legal orders. The unprotected policy counts them using **5,715** unique states. These are combinatorial counts for the configured workload. The fraction of bad orders is not an estimate of production failure rates.

## Standalone build

Open `docs/index.html` directly in a modern browser. It bundles the model, styles, fonts, replay controls and test generator, so it can run offline. Rebuild it with `npm run portable`. Local files share links to the hosted origin. On GitHub Pages, shared links use the Pages address.

The [Worker edition](https://raceframe.blithepatio64.chatgpt.site/) also offers a server-generated test and source archive. Its host may ask visitors to sign in. The GitHub Pages build runs entirely in the browser.

## Run locally

From the repository root, run `cd raceframe`. Use Node.js 24+ and the `zip` utility for the optional downloadable source archive. No npm install, API keys or database service are needed.

```sh
npm test
npm start
# Open http://localhost:3000
```

```sh
npm run check
npm run check -- 'v1.seat.1.110-011.unsafe.ABABAB.6'
npm run bench
npm run build
npm run validate
```

The checker also accepts a complete replay URL as a quoted argument. The CLI verifies each database frame against the JavaScript model. The included GitHub Actions template is for running this folder as a standalone repository.

## Four invariants

| Workload | Rule | Atomic implementation |
| --- | --- | --- |
| Train journeys | No leg has negative inventory | Conditional update across all requested legs |
| Wallet | No negative balance | Conditional debit |
| Webhook delivery | At most one credit per event key | Unique key plus conflict handling |
| Counter | Stored value equals completed increments | In-place SQL increment |

## Design

- `src/model.js` contains the state transition function, exact schedule counts, rank selection and nearest opposite outcome search.
- `src/sql.js` independently executes parameterized SQL on an ephemeral in-memory database in Node. `src/export.js` creates a self-contained regression test.
- `web/` renders the replay, policy comparison, share links and interactive SVG. There are no analytics scripts or third-party calls.
- `worker/index.js` serves fixed assets, health and validated test exports. `scripts/build.mjs` builds one portable Worker ES module. `scripts/serve.mjs` adapts it to Node HTTP.
- `tests/` compares the checker with independent enumeration, validates the exported code in a clean directory and exercises HTTP boundaries.

[Algorithm notes](docs/ALGORITHM.md) · [Security and operations](SECURITY.md) · [Debugging a failure](docs/DEBUGGING.md)

## Scope

The browser simulates two to five requests. A request has three ordered events and each event is indivisible. SQLite executes a deterministic order of statements on one connection in the exported test. This does not model database locks, network failures, scheduler fairness, concurrent OS threads or arbitrary application code. The rail example models inventory per leg, without assigning individual seats in multi-seat coaches. The webhook example guards a local ledger entry only.

### Background reading

[SQLite transactions](https://www.sqlite.org/lang_transaction.html) · [SQLite UPSERT](https://www.sqlite.org/lang_upsert.html) · [Node SQLite](https://nodejs.org/api/sqlite.html) · [Stateright model checking](https://www.stateright.rs/seeking-consensus.html) · [OWASP REST security guidance](https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html)

Inter is distributed under the [SIL Open Font License](web/fonts/OFL.txt).
