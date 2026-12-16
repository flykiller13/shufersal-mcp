import type { Page } from "puppeteer";
import { browserState } from "./browser.js";
import { CONFIG } from "./config.js";

export function result(data: object, isError = true) {
    return { isError, content: [{ type: "text" as const, text: JSON.stringify(data) }] };
}

// All cart tools use the same tab, including during verification.
let busy = false;
export function cartWrite<T>(write: (item: T, page: Page) => Promise<ReturnType<typeof result>>) {
    return async (item: T) => {
        if (busy) return result({ status: "not_sent", message: "Another cart change is in progress. Check get_cart when it finishes." });
        const page = browserState.page;
        if (!page || page.isClosed() || !page.url().startsWith(CONFIG.SHUFERSAL_BASE_URL)) {
            return result({ status: "not_sent", message: "Use open_shufersal and confirm the session before changing the cart." });
        }
        busy = true;
        try {
            return await write(item, page);
        } finally {
            busy = false;
        }
    };
}

export async function refreshStore(page: Page) {
    const base = CONFIG.SHUFERSAL_BASE_URL;
    try {
        // Navigate with GET so refreshing cannot resubmit a form.
        const navigation = await page.goto(base, { waitUntil: "domcontentloaded", timeout: 15000 });
        return navigation?.ok() === true && page.url().startsWith(base);
    } catch {
        // The cart endpoint may still be reachable after a navigation timeout.
        return false;
    }
}
