# Shufersal MCP plan

Written 2026-12-17. This plan covers the server work identified in Smarket's 2026-12-16 review.

See [working rules](../AGENTS.md), [decisions](Decisions.md) and [observed store behavior](ShufersalMCP.md).

## Where it stands

All six steps are implemented. Live checks verified additions for all three selling methods, fractional weights, absolute edits and removal. See [observed store behavior](ShufersalMCP.md).

The [fork](https://github.com/flykiller13/shufersal-mcp) is `origin`. The original repository is `upstream`. Local `main` tracks `origin/main`.

## Build order

1. **Connect the fork.** Check for an existing user fork of [matipojo/shufersal-mcp](https://github.com/matipojo/shufersal-mcp.git). Create it if absent. Keep the original as `upstream` and configure the fork as `origin`. Verify fetch and push URLs, branch tracking and the local entry point used by Smarket.
2. **Read the cart.** Identify how the site loads individual lines. Return product codes, names, selling methods, quantities with units, weights, line prices and the store total. Compare with Chrome for empty and mixed carts. Distinguish a failed read from an empty cart.
3. **Verify additions.** Capture the previous quantity, parse the add response, reload the visible cart and compare the actual change with the request. Check a new item, an existing line, an invalid product and an interrupted request. A retry must not double the quantity.
4. **Support fractional weights.** Expose `weightIncrement` in search and validate kilograms against the product's step in grams. Check that eligible produce accepts 0.5 kg, invalid steps are rejected and packages and units remain whole counts.
5. **Edit and remove lines.** Set an absolute quantity or remove the selected line. Read back the result and total. Check a half-kilo item can be changed and removed without affecting other lines.
6. **Simplify setup.** Remove the shopping-list gate while keeping existing callers working. Align the package executable and build script with the compiled path. Verify a clean Windows build, direct opening and profile reuse. Update the README when behavior changes.

For each step, add offline regression coverage with synthetic or sanitized data. Keep live checks separate and record what was actually verified. Smarket owns draft reconciliation and session progress.

## Later candidates

- Offer cart reading, verified additions and weight increments upstream once tested.

## Progress

- 2026-12-17 — Documented the original implementation, Smarket requirements and known configuration issues. Fork setup and implementation remain pending.
- 2026-12-17 — Completed step 1. Verified the GitHub parent, both fetch and push URLs, and branch tracking at `686c086`. Both Smarket clients use `dist/src/index.js` and the same profile. Lint and `node --test tests/startup.test.mjs` passed offline. TypeScript compiled, then the Windows chmod step failed on `dist/*.js`.
- 2026-12-17 — Completed step 2. Compared the reader with Chrome for an empty guest cart and a user-filled mixed cart. All five lines and the store total matched. Unit and weight lines were verified live. Package counts were tested offline only. Lint and `node --test tests/*.test.mjs` passed. TypeScript compiled before the known chmod failure.
- 2026-12-17 — Updated Puppeteer from 24.10.1 to 26.2.0 and added explicit Node types. Lint, TypeScript and all three offline tests passed on Node 24.14.1, including script execution in a temporary Chrome profile. The known Windows chmod failure remains. No live performance check.
- 2026-12-17 — Built step 3. Intercepted Chrome tests covered new and existing lines, invalid products, ignored and partial changes, interrupted replies, failed reads and retries without duplicate writes. Lint, TypeScript and all four offline tests passed. The Windows chmod failure remains. Live addition and visible refresh checks await user approval.
- 2026-12-17 — Built step 4. Guest search returned 500 g increments for two weighted onion results. Local validation accepted 0.5 kg and rejected 0.25 kg for both. Offline Chrome tests verified half-kilo additions, changed and missing increments, invalid steps and whole-count restrictions. Lint, TypeScript and all four tests passed. Windows chmod still failed. No live writes.
- 2026-12-17 — Built step 5. Checked the public storefront script and tested absolute edits and removal in intercepted Chrome. A 0.5 kg line changed to 1.5 kg, returned to 0.5 kg and was removed while the other line stayed intact. Tests also covered ambiguous entries, interrupted replies, retries and unexpected changes to other lines. Lint, TypeScript and all five offline tests passed. Windows chmod still failed. Live editing, removal and visible refresh await approval.
- 2026-12-17 — Completed step 6. The package executable and chmod now target `dist/src/index.js`. Lint, all six offline tests and a clean Windows build with locked dependencies passed. Verified direct opening in visible guest Chrome, including availability of the store API. Intercepted Chrome tests confirmed both legacy flags and profile persistence across restarts. Updated the README. No live cart changes.
- 2026-12-17 — Ran approved live checks for steps 3–5. New 0.5 kg lines, request-ID replay, rejection of 0.25 kg for a 500 g step, absolute edits to 2 and 0.5 kg and single-line removal passed. Existing weighted additions returned `uncertain` twice because the store applied the requested quantity as an absolute value. Invalid products and interrupted replies remain offline-only checks. All removals preserved other quantities. Two intermediate Chrome comparisons timed out. After reload, Chrome and get_cart agreed on an empty cart and zero total. Lint, build and all six offline tests passed.
- 2026-12-17 — Fixed existing-line additions after confirming that units and packages also use absolute quantities. Updated the offline store simulation and regression checks. Lint, build and all six tests passed. Live checks verified 0.5 + 1 = 1.5 kg and 1 + 2 = 3 for packages and units. Replaying each existing-line request sent no additional write. Chrome matched all reads, including the empty cart after reload.
