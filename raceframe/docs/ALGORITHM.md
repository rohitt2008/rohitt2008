# Counting schedules and finding the closest counterexample

## The model

A request has three ordered ticks. Read records the information required by a later decision. Check validates the snapshot, or refreshes it for the recheck policy. Write attempts one change, or consumes a no-op tick after a rejection. Keeping rejection ticks gives all policies the same schedule space. The counter always writes. The other workloads only decrease their resource.

With n labelled requests there are `(3n)! / (3!)^n` orders. For n = 5 this is 168,168,000. The maximum count fits exactly in a JavaScript Number. Only integer inputs in fixed ranges are accepted.

## Why state merging is safe

The state contains a program counter per request, a local snapshot per active request and the shared values. For a debit or reservation, the local snapshot only has to remember whether the original amount fit. A counter keeps the actual value. A completed request no longer needs its snapshot. A display-only flag indicating whether the most recent write committed has no effect on successors, so the memo key omits it.

Every edge advances one program counter and the graph is acyclic. At a terminal state the number of suffixes is one. Its failed count is one if the invariant is broken, otherwise zero. At any other state, sum these pairs over the enabled requests. Merging suffixes preserves multiplicity because each incoming path contributes a separate copy of the result.

Violations persist in these four models. Inventory, balances and remaining credits never increase. Once a view is lost, a write of a past snapshot plus one cannot make up the missing increment. This justifies terminal counting. A model with repair or refill events would need a history flag for ever-violated properties.

## Finding order number k

For each enabled request in alphabetical order, inspect its suffix count. Skip whole branches until the requested rank falls inside one. Continue recursively. Passing and failing filters use the corresponding counts. This avoids constructing the full list of orders.

## Minimum adjacent swaps

Label each event by request and occurrence number. To build a target order, consume one request's next event from the input. Every earlier unconsumed event that it passes contributes exactly one inversion. The consumed set is determined by the program counters, so the future cost is independent of the already selected prefix.

The terminal cost is zero for the desired outcome and infinity otherwise. Minimize the number of newly created inversions plus the optimal suffix cost across all enabled events. Equal costs retain the first alphabetical option. The inversion count is a lower bound since one adjacent swap changes it by one. Pulling each selected event forward realizes that bound. Events of the same request are never swapped.

## Cost

Let S be reachable states and n be requests. Counting visits at most n successors per state. Copying and serializing the bounded arrays costs O(n) per edge. The current implementation therefore uses O(S n²) time and O(S n) space. The nearest-order search has the same order of growth with three events per request. Depth is exactly 3n.

## Test oracles

- Compare every two-request schedule to actual in-memory SQLite statements under three policies.
- Check closest results against all opposite outcomes for every two-request preset.
- Enumerate all 1,680 three-request orders independently per preset and policy.
- Differentially execute every three-request order in a custom overlapping train workload under all three policies.
- At five requests, check exact multinomial count, first and last rank, selected SQL traces and all atomic failure totals.
