import type { Page } from "puppeteer";
import { CONFIG } from "./config.js";

export async function readCart(page: Page) {
	const { lines, total, currency } = await readCartEntries(page);
	return { lines, total, currency };
}

// Entry numbers are transient store identifiers. Never accept them from clients.
export async function readCartEntries(page: Page) {
	return page.evaluate(async (url) => {
		const response = await fetch(url, {
			mode: "same-origin",
			cache: "no-store",
			redirect: "error",
			headers: { "X-Requested-With": "XMLHttpRequest" },
			signal: AbortSignal.timeout(15000),
		});
		if (!response.ok) throw new Error("Cart request failed");

		// Keep the response inert and return only cart fields to Node.
		const template = document.createElement("template");
		template.innerHTML = await response.text();
		const cart = template.content;
		function number(value: string | null | undefined) {
			const text = value?.trim();
			if (!text || !/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(text)) {
				throw new Error("Invalid cart number");
			}
			const result = Number(text.replace(/,/g, ""));
			if (!Number.isFinite(result)) throw new Error("Invalid cart number");
			return result;
		}

		const count = number(cart.querySelector(".miglog-cart-summary-itemnum")?.textContent);
		const total = number(cart.querySelector(".miglog-cart-summary-totalprice")?.firstChild?.nodeValue);
		const rows = cart.querySelectorAll(".miglog-cart-middleContent .miglog-cart-prod-wrp");
		const entryNumbers: (number | null)[] = [];
		const lines = Array.from(rows, row => {
			const product = row.querySelector<HTMLElement>(".miglog-prod[data-entry-qty]");
			const entry = product?.dataset.entryNumber;
			entryNumbers.push(entry && /^\d+$/.test(entry) && Number.isSafeInteger(Number(entry)) ? Number(entry) : null);
			const code = product?.dataset.productCode?.trim();
			const name = product?.querySelector(".miglog-prod-name")?.textContent?.trim();
			const input = product?.querySelector<HTMLInputElement>("input[name=qty]");
			const sellingMethod = input?.dataset.miglogSellingmethod;
			if (!code || !name || !input ||
				(sellingMethod !== "BY_UNIT" && sellingMethod !== "BY_WEIGHT" && sellingMethod !== "BY_PACKAGE")) {
				throw new Error("Unrecognized cart line");
			}
			const quantity = number(input.value);
			const weighted = sellingMethod === "BY_WEIGHT";
			if (quantity <= 0 || quantity !== number(product?.dataset.entryQty) ||
				(!weighted && !Number.isSafeInteger(quantity))) {
				throw new Error("Inconsistent cart quantity");
			}
			const unit = weighted ? "kg" : sellingMethod === "BY_PACKAGE" ? "package" : "unit";
			const weightGrams = weighted ? Math.round(quantity * 1000) : null;
			const linePrice = number(product?.querySelector(".miglog-prod-totalPrize")?.firstChild?.nodeValue);
			return { code, name, sellingMethod, quantity, unit, weightGrams, linePrice };
		});
		if (lines.length !== count || (!count && total !== 0)) throw new Error("Incomplete cart");
		return { lines, total, currency: "ILS", entryNumbers };
	}, new URL("cart/load", CONFIG.SHUFERSAL_BASE_URL).href);
}
