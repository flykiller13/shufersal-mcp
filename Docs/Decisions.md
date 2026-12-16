# Shufersal MCP decisions

See the [plan](Plan.md) for build order. Move settled questions into the dated record. Ask the user before resolving open product choices.

## Made

| Date | Decision | Reason |
| --- | --- | --- |
| 2026-10-10 | Smarket uses a local build of the Puppeteer server as its first store backend. | Store-specific identifiers and response handling belong here. |
| 2026-12-16 | Maintain a fork of the original project. | Smarket needs cart inspection, verified mutations and fractional weights. |
| 2026-12-17 | Use the fork as `origin` and retain the original as `upstream`. | Keep a path for upstream updates and contributions. Remote setup verified. |
| 2026-12-17 | Keep the persistent, visible browser and manual login and checkout. | The user can inspect the same session that receives cart changes. |
| 2026-12-17 | Verify writes against cart lines and report uncertainty explicitly. | HTML acknowledgments and aggregate totals cannot confirm a specific quantity. |
| 2026-12-17 | Read fresh cart HTML in the shared browser and return only selected fields. | The page can be stale. Reject incomplete reads and preserve the store total independently of line prices. |
| 2026-12-17 | Accept an optional request ID and keep the original quantity in server memory for rechecks. | Existing callers can still add products. A retry with the same ID can verify a lost reply without posting again. Restarting clears this protection. |
| 2026-12-17 | Cache weight increments from search by browser page and product code. Validate in grams and submit kilograms. | The store provides the step in grams. Existing callers can continue passing the quantity alone. |
| 2026-12-17 | Use `set_cart_quantity` for absolute edits and zero for removal. Resolve the entry number from a fresh read and compare other line quantities after writing. | Store entry numbers can change. A successful target change alone could hide a change to a different line. |
| 2026-12-17 | Allow direct opening and ignore the optional `hasCreatedShoppingList` boolean. | Smarket manages lists independently. Existing callers can keep sending the flag. |
| 2026-12-17 | Keep the MCP add quantity incremental and send the sum of the fresh baseline and increment to the store. Add weights in grams. | Live checks showed that the store replaces existing weights, unit counts and package counts. Rechecks must retain the original baseline and increment. |

## Open

- **How should the server handle a missing weight increment?** All sampled weighted search results included a step. Until a fallback is agreed, fractional additions need a known step and whole kilograms remain available. Confirm with the user before assuming any default step.
