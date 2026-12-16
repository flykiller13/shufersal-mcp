import assert from "node:assert/strict";
import test from "node:test";
import puppeteer from "puppeteer";
import { readCart } from "../dist/src/cart.js";
import { CONFIG } from "../dist/src/config.js";

import { summary, row } from "./cart-fixtures.mjs";

test("read fresh cart HTML offline", async t => {
    const browser = await puppeteer.launch({ headless: true });
    t.after(() => browser.close());
    const page = await browser.newPage();
    const base = CONFIG.SHUFERSAL_BASE_URL;
    let body = summary(0, "0.00");
    let status = 200;
    await page.setRequestInterception(true);
    page.on("request", request => {
        if (request.url() === base) return request.respond({ contentType: "text/html", body: summary(9, "90") });
        if (request.url() === base + "cart/load" && request.method() === "GET") {
            return request.respond({ status, contentType: "text/html", body });
        }
        return request.abort();
    });
    await page.goto(base);
    assert.deepEqual(await readCart(page), { lines: [], total: 0, currency: "ILS" });
    const unit = row("001", "BY_UNIT", 2, "12.00");
    const weighed = row("002", "BY_WEIGHT", "0.50", "3.50");
    const pack = row("003", "BY_PACKAGE", 1, "1,000.00");
    body = summary(3, "1,010.00", unit + weighed + pack);
    const name = "Test & sample";
    assert.deepEqual(await readCart(page), {
        lines: [
            { code: "001", name, sellingMethod: "BY_UNIT", quantity: 2, unit: "unit", weightGrams: null, linePrice: 12 },
            { code: "002", name, sellingMethod: "BY_WEIGHT", quantity: 0.5, unit: "kg", weightGrams: 500, linePrice: 3.5 },
            { code: "003", name, sellingMethod: "BY_PACKAGE", quantity: 1, unit: "package", weightGrams: null, linePrice: 1000 },
        ],
        total: 1010, currency: "ILS",
    });
    for (body of [
        "<form>Login</form>", summary(1, "15"), summary(0, "10"), summary("", ""), summary(0, "oops"),
        summary(0, "0", unit), summary(2, "12", unit), summary(1, "12", unit.replace("BY_UNIT", "UNKNOWN")),
        summary(1, "3.50", weighed.replace("BY_WEIGHT", "BY_UNIT")),
        summary(1, "12", unit.replace('value="2"', 'value="1"')),
        summary(1, "12", unit.replace("12.00", "")), summary(1, "12", unit.replace("001", "")),
    ]) {
        await assert.rejects(readCart(page));
    }
    status = 503;
    body = summary(0, "0.00");
    await assert.rejects(readCart(page));
});
