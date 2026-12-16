import assert from "node:assert/strict";
import test from "node:test";
import puppeteer from "puppeteer";
import { browserState } from "../dist/src/browser.js";
import { CONFIG } from "../dist/src/config.js";
import { registerAddToShufersalCartTool } from "../dist/src/tools/add-to-shufersal-cart.js";
import { registerSearchShufersalTool } from "../dist/src/tools/search-shufersal.js";
import { summary, row } from "./cart-fixtures.mjs";

test("verify additions in an intercepted browser session", async t => {
    const browser = await puppeteer.launch({ headless: true });
    t.after(() => browser.close());
    const page = await browser.newPage();
    browserState.setBrowser(browser, page);
    let handler;
    registerAddToShufersalCartTool({ registerTool: (_, __, callback) => { handler = callback; } });
    const base = CONFIG.SHUFERSAL_BASE_URL;
    let count = 0;
    let kg = 0;
    let packages = 0;
    let weightIncrement = 500;
    let mode = "normal";
    let posts = 0;
    let visits = 0;
    let unreadable = false;
    await page.exposeFunction("fakeAdd", (path, payload) => {
        posts++;
        const data = JSON.parse(payload);
        if (data.productCode === "002" && data.sellingMethod === "BY_WEIGHT" && data.frontQuantity === data.qty) {
            kg = data.qty;
            return '<div class="ack"></div>';
        }
        if (data.productCode === "004" && data.sellingMethod === "BY_PACKAGE" && data.frontQuantity === data.qty) {
            packages = data.qty;
            return '<div class="ack"></div>';
        }
        if (path !== "/cart/add" || data.productCode !== "001" || data.sellingMethod !== "BY_UNIT" ||
            data.frontQuantity !== data.qty || data.productCodePost !== data.productCode) {
            return '<div class="error">private</div>';
        }
        if (mode !== "ignored") count = mode === "partial" ? count + 1 : data.qty;
        if (mode === "lost") throw new Error("private");
        if (mode === "unreadable") unreadable = true;
        return ' <div class="ack">private</div>';
    });
    await page.setRequestInterception(true);
    page.on("request", request => {
        if (request.url() === base) {
            visits++;
            return request.respond({ contentType: "text/html", body: "<script>window.ajaxCall = window.fakeAdd</script>" });
        }
        if (request.url().startsWith(base + "search/results?")) {
            const results = [{ code: "002", sellingMethod: { code: "BY_WEIGHT" }, weightIncrement }];
            return request.respond({ contentType: "application/json", body: JSON.stringify({ results }) });
        }
        if (request.url() === base + "cart/load") {
            const rows = (count ? row("001", "BY_UNIT", count, count * 4) : "") +
                (kg ? row("002", "BY_WEIGHT", kg, kg * 8) : "") +
                (packages ? row("004", "BY_PACKAGE", packages, packages * 5) : "");
            const body = summary([count, kg, packages].filter(Boolean).length, count * 4 + kg * 8 + packages * 5, rows);
            return request.respond({ contentType: "text/html", body: unreadable ? "private" : body });
        }
        return request.abort();
    });
    await page.goto(base);
    async function add(overrides, status) {
        const reply = await handler({ product_id: "001", sellingMethod: "BY_UNIT", qty: 2, ...overrides });
        const text = reply.content[0].text;
        assert.doesNotMatch(text, /private/);
        const data = JSON.parse(text);
        assert.equal(data.status, status, text);
        assert.equal(reply.isError, status !== "verified");
        return data;
    }
    unreadable = true;
    await add({}, "not_sent");
    assert.equal(posts, 0);
    unreadable = false;
    const first = await add({ requestId: "first" }, "verified");
    assert.deepEqual([first.before, first.after, first.total, first.refreshed, first.response], [0, 2, 8, true, "html"]);
    assert.equal(visits, 2);
    await add({ requestId: "first" }, "verified");
    await add({ requestId: "first", qty: 3 }, "not_sent");
    assert.equal(posts, 1);
    const existing = await add({}, "verified");
    assert.deepEqual([existing.before, existing.after], [2, 4]);
    const invalid = await add({ product_id: "invalid" }, "uncertain");
    assert.deepEqual([invalid.response, invalid.after], ["error", 0]);
    mode = "ignored";
    await add({ requestId: "ignored" }, "uncertain");
    mode = "partial";
    const partial = await add({ requestId: "partial" }, "uncertain");
    assert.deepEqual([partial.before, partial.expected, partial.after], [4, 6, 5]);
    mode = "lost";
    const lost = await add({}, "verified");
    assert.equal(lost.response, "interrupted");
    await add({}, "verified");
    assert.equal(posts, 6);
    mode = "unreadable";
    await add({ requestId: "recover" }, "uncertain");
    unreadable = false;
    const recovered = await add({ requestId: "recover" }, "verified");
    assert.deepEqual([recovered.before, recovered.after, recovered.response], [7, 9, "recheck"]);
    assert.equal(posts, 7);

    mode = "normal";
    let search;
    registerSearchShufersalTool({ registerTool: (_, __, callback) => { search = callback; } });
    const weighted = { product_id: "002", sellingMethod: "BY_WEIGHT", qty: 0.5 };
    await add(weighted, "not_sent");
    const reply = await search({ query: "onion" });
    assert.match(reply.content[0].text, /"weightIncrement": 500/);
    await add({ ...weighted, product_id: "003" }, "not_sent");
    for (const qty of [0.25, 0.50001, 1.25]) await add({ ...weighted, qty }, "not_sent");
    for (const sellingMethod of ["BY_UNIT", "BY_PACKAGE"]) await add({ sellingMethod, qty: 1.5 }, "not_sent");
    assert.equal(posts, 7);
    const half = await add(weighted, "verified");
    assert.deepEqual([half.before, half.after, half.total], [0, 0.5, 40]);
    assert.equal((await add(weighted, "verified")).after, 1);
    weightIncrement = 750;
    await search({ query: "onion" });
    await add({ ...weighted, qty: 1 }, "not_sent");
    await add({ ...weighted, qty: 0.75 }, "verified");
    weightIncrement = undefined;
    await search({ query: "onion" });
    await add({ ...weighted, qty: 0.75 }, "not_sent");
    assert.equal(posts, 10);

    const pack = { product_id: "004", sellingMethod: "BY_PACKAGE", qty: 1 };
    await add(pack, "verified");
    const more = { ...pack, qty: 2, requestId: "more" };
    const added = await add(more, "verified");
    assert.deepEqual([added.before, added.qty, added.expected, added.after], [1, 2, 3, 3]);
    assert.equal((await add(more, "verified")).response, "recheck");
    await add({ ...pack, qty: Number.MAX_SAFE_INTEGER }, "not_sent");
    assert.equal(posts, 12);

    weightIncrement = 100;
    kg = 0.1;
    await search({ query: "onion" });
    const decimal = await add({ ...weighted, qty: 0.2 }, "verified");
    assert.deepEqual([decimal.expected, decimal.after], [0.3, 0.3]);
});
