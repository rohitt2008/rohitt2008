# From a failing replay to a fix

1. Save the replay link. Copy the part after the hash or the whole URL as a quoted CLI argument.
2. Run `npm run check -- 'v1.seat.1.110-011.unsafe.ABABAB.6'`. The CLI replays every policy in both engines and fails if their data or decisions differ.
3. Inspect the State tab at step five. Only the first two legs have gone from one to zero. Step six subtracts another seat from the middle leg even though its remaining inventory is zero.
4. Compare the SQL tab before and after **Apply atomic fix**. All affected legs must have capacity in the same update. Zero changed rows means the booking failed without a partial reservation.
5. To debug the model, put a breakpoint in `step` in `src/model.js`. To debug actual SQL, inspect `write.run` in `src/sql.js`. Use `node --inspect-brk cli/check.mjs` to pause at startup.
6. Add the reproducer to `tests/core.test.js`. Run `npm test`, then `npm run bench`. Compare state counts first. Wall-clock timings vary by machine.

## Common questions

**Why not check again immediately before writing?** Another request can write between the recheck and the effect. The default schedule has both checks before either write.

**Why does a broken case pass the exported test?** That assertion checks that the known counterexample is reproduced exactly. The atomic fixture separately requires that every step maintains the invariant.

**Why can two bookings succeed with only one seat?** Adjacent journeys can reuse the seat after a passenger leaves. Configure Bhopal to Jhansi and Jhansi to Delhi to exercise that boundary.

**What if the real effect is an external payment?** A local unique key alone cannot atomically commit a remote network effect. That would require an end-to-end protocol with the remote provider, retry semantics and reconciliation. The example deliberately checks the credit ledger only.
