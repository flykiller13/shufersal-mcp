/* global window, console */
import assert from "node:assert/strict";
import test from "node:test";
import puppeteer from "puppeteer";
import { browserState, executeScript } from "../dist/src/browser.js";

test("executeScript reuses Chrome and restores the page console", async t => {
    const browser = await puppeteer.launch({ headless: true });
    t.after(() => browser.close());
    const [page] = await browser.pages();
    browserState.setBrowser(browser, page);
    await page.evaluate(() => { window.initialLog = console.log; });
    const response = await executeScript(value => {
        console.log("received", value);
        return value;
    }, ["test"]);
    assert.deepEqual(response, { result: "test", logs: ["[log] received test"] });
    assert.equal(await page.evaluate(() => console.log === window.initialLog), true);
});
