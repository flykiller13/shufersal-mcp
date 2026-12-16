# Shufersal MCP

This TypeScript server connects MCP clients to Shufersal through a visible Puppeteer browser. The goal is to maintain a fork of [matipojo/shufersal-mcp](https://github.com/matipojo/shufersal-mcp) that lets Smarket verify and edit a grocery cart.

Read [the plan](Docs/Plan.md) and [decisions](Docs/Decisions.md) before starting. Update the plan when work is built or checked. Record decisions as they are made and ask before settling open questions.

## Layout

- `src/index.ts` starts the stdio server and registers tools and browser logs.
- `src/tools/` contains the tool handlers and their exports.
- `src/browser.ts` manages the shared page, browser session and script execution.
- `src/config.ts` defines the store URL, profile directory, search limit and timeout.
- `src/types.shufersal.ts` describes store data and the browser API.
- [Shufersal notes](Docs/ShufersalMCP.md) track observed behavior and workarounds. Add new findings there.

## Working rules

- Work in small steps. Add offline tests with each change and let the user check each step before continuing.
- Keep preferences, drafting, approvals and order history management in Smarket.
- Only change a live cart with user approval. The user logs in, checks out and pays.
- Keep browser profiles, raw account responses, personal details and payment data out of commits, fixtures and reports.
- Verify the live cart before retrying an uncertain write. Report unresolved differences.

## Git and tools

Check `git remote -v` before pushing. The intended setup is the user's fork as `origin` and the original repository as `upstream`. Keep unrelated changes in separate commits and use imperative subjects without prefixes.

Run `npm run lint`, `npm run build` and `node --test "tests/*.test.mjs"`. See the [README](README.md) for the local entry point.
