import assert from "node:assert/strict";
import test from "node:test";
import puppeteer from "puppeteer";
import { browserState } from "../dist/src/browser.js";
import { CONFIG } from "../dist/src/config.js";
import { rememberWeightSteps } from "../dist/src/quantities.js";
import { registerSetCartQuantityTool } from "../dist/src/tools/set-cart-quantity.js";
import { registerAddToShufersalCartTool } from "../dist/src/tools/add-to-shufersal-cart.js";
import { summary, row } from "./cart-fixtures.mjs";

test("edit a single cart entry and verify the complete cart offline", async t => {
    const browser = await puppeteer.launch({ headless: true });
    t.after(() => browser.close());
    const page = await browser.newPage();
    browserState.setBrowser(browser, page);
    const tools = {};
    const server = { registerTool(name, _, callback) { tools[name] = callback; } };
    registerSetCartQuantityTool(server);
    registerAddToShufersalCartTool(server);
    const base = CONFIG.SHUFERSAL_BASE_URL;
    let kg = 0.5, units = 2, entry = 0, mode = "normal";
    const calls = [];
    await page.exposeFunction("storeUpdate", (path, body, type) => {
        calls.push([path, body, type]);
        if (mode !== "ignored") kg = body.quantity;
        if (mode === "lost") throw new Error("private");
        if (mode === "collateral") units++;
        if (mode === "failRead") mode = "unreadable";
        return "private";
    });
    await page.setRequestInterception(true);
    page.on("request", request => {
        if (request.url() === base) return request.respond({ contentType: "text/html",
            body: "<script>window.ajaxCall=(path,body,cb,type)=>window.storeUpdate(path,body,type)</script>" });
        if (request.url() !== base + "cart/load") return request.abort();
        const unit = row("001", "BY_UNIT", units, units * 4).replace("data-entry-qty", 'data-entry-number="9" data-entry-qty');
        const weighted = kg ? row("002", "BY_WEIGHT", kg, kg * 8)
            .replace("data-entry-qty", `data-entry-number="${entry}" data-entry-qty`) : "";
        const duplicate = mode === "duplicate" ? weighted : "";
        const html = summary(1 + Number(!!kg) + Number(!!duplicate), units * 4 + kg * 8, unit + weighted + duplicate);
        return request.respond({ contentType: "text/html", body: mode === "unreadable" ? "private" : html });
    });
    await page.goto(base);
    const item = { product_id: "002", sellingMethod: "BY_WEIGHT", qty: 1.5 };
    async function edit(args, status) {
        const reply = await tools.set_cart_quantity({ ...item, ...args });
        const text = reply.content[0].text;
        assert.doesNotMatch(text, /private|entryNumber/);
        const data = JSON.parse(text);
        assert.equal(data.status, status, text);
        assert.equal(reply.isError, status !== "verified");
        return data;
    }
    await edit({}, "not_sent");
    rememberWeightSteps(page, [{ code: "002", sellingMethod: { code: "BY_WEIGHT" }, weightIncrement: 500 }]);
    await edit({ qty: 0.25 }, "not_sent");
    await edit({ product_id: "001", sellingMethod: "BY_UNIT" }, "not_sent");
    await edit({ sellingMethod: "BY_PACKAGE", qty: 1 }, "not_sent");
    for (entry of ["", "bad", 9]) await edit({}, "not_sent");
    entry = 0;
    mode = "duplicate";
    await edit({}, "not_sent");
    mode = "normal";
    await edit({ qty: 0.5 }, "verified");
    assert.equal(calls.length, 0);
    const pending = edit({ requestId: "increase" }, "verified");
    assert.equal((await tools.add_to_shufersal_cart(item)).isError, true);
    const first = await pending;
    assert.deepEqual([first.before, first.after, first.total, first.refreshed], [0.5, 1.5, 20, true]);
    assert.deepEqual(calls[0], ["/cart/update?entryNumber=0&qty=1.5&sellingMethod=BY_WEIGHT",
        { quantity: 1.5 }, "application/x-www-form-urlencoded; charset=UTF-8"]);
    await edit({ requestId: "increase", qty: 0 }, "not_sent");
    mode = "ignored";
    await edit({ qty: 1 }, "uncertain");
    await edit({ qty: 1 }, "uncertain");
    assert.equal(calls.length, 2);
    mode = "lost";
    assert.equal((await edit({ qty: 1, requestId: "lost" }, "verified")).response, "interrupted");
    mode = "failRead";
    await edit({ qty: 0.5, requestId: "recover" }, "uncertain");
    mode = "normal";
    assert.equal((await edit({ qty: 0.5, requestId: "recover" }, "verified")).response, "recheck");
    assert.equal(calls.length, 4);
    entry = 7;
    const removed = await edit({ qty: 0, requestId: "remove" }, "verified");
    assert.deepEqual([removed.before, removed.after, removed.total, removed.otherLinesUnchanged], [0.5, 0, 8, true]);
    assert.equal(calls[4][0], "/cart/update?entryNumber=7&qty=0&sellingMethod=BY_WEIGHT");
    await edit({ qty: 0, requestId: "remove" }, "verified");
    await edit({ requestId: "missing" }, "not_sent");
    assert.equal(calls.length, 5);
    kg = 1;
    mode = "collateral";
    const changed = await edit({ qty: 0, requestId: "collateral" }, "uncertain");
    assert.equal(changed.otherLinesUnchanged, false);
});
