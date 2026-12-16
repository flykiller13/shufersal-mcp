/* global localStorage */
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";
import test from "node:test";
import puppeteer from "puppeteer";

test("open directly or with either legacy flag and reuse the configured profile", async t => {
    const profile = await mkdtemp(join(tmpdir(), "shufersal-open-"));
    let activeBrowser;
    t.after(async () => {
        await activeBrowser?.close();
        await rm(profile, { recursive: true, force: true, maxRetries: 5 });
    });
    process.env.PUPPETEER_USER_DATA_DIR = profile;
    const { registerOpenShufersalTool } = await import("../dist/src/tools/open-shufersal.js");
    const { CONFIG } = await import("../dist/src/config.js");
    const { browserState } = await import("../dist/src/browser.js");
    const launch = puppeteer.launch.bind(puppeteer);
    const openBrowser = async options => {
        assert.equal(options.userDataDir, profile);
        const browser = await launch({ ...options, headless: true });
        activeBrowser = browser;
        const [page] = await browser.pages();
        await page.setRequestInterception(true);
        page.on("request", request => request.url() === CONFIG.SHUFERSAL_BASE_URL
            ? request.respond({ contentType: "text/html", body: "<title>Offline store</title>" })
            : request.abort());
        return browser;
    };
    const mocked = t.mock.method(puppeteer, "launch", openBrowser);
    let open;
    registerOpenShufersalTool({ registerTool: (_, __, handler) => { open = handler; } });
    for (const args of [{}, { hasCreatedShoppingList: false }, { hasCreatedShoppingList: true }]) {
        const result = await open(args);
        assert.ok(!result.isError, result.content[0].text);
        assert.equal(await browserState.page.title(), "Offline store");
        await browserState.page.goto("about:blank");
    }
    assert.equal(mocked.mock.callCount(), 1);
    await open({});
    await browserState.page.evaluate(() => localStorage.setItem("marker", "saved"));
    await browserState.browser.close();
    const reopened = await openBrowser({ userDataDir: profile });
    const [page] = await reopened.pages();
    await page.goto(CONFIG.SHUFERSAL_BASE_URL);
    assert.equal(await page.evaluate(() => localStorage.getItem("marker")), "saved");
});
