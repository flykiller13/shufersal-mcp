import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Page } from "puppeteer";
import { cartWrite, refreshStore, result } from "../cart-write.js";
import { readCart } from "../cart.js";
import { CONFIG } from "../config.js";
import { quantityError } from "../quantities.js";

const inputSchema = {
    product_id: z.string().trim().min(1).describe("Product ID from search results"),
    sellingMethod: z.enum(["BY_UNIT", "BY_PACKAGE", "BY_WEIGHT"]),
    qty: z.number().finite().positive().describe("Amount to add in kilograms (multiples of the searched step), whole units or packages"),
    comment: z.string().optional(),
    requestId: z.string().trim().min(1).max(128).optional().describe(
        "Unique ID per approved addition. Reuse the same ID for retries within this server session."
    ),
};
type Addition = z.infer<z.ZodObject<typeof inputSchema>>;
type Cart = Awaited<ReturnType<typeof readCart>>;

function quantity(cart: Cart, item: Addition) {
    const lines = cart.lines.filter(line => line.code === item.product_id && line.sellingMethod === item.sellingMethod);
    if (lines.length > 1) throw new Error("Ambiguous cart line");
    return lines[0]?.quantity ?? 0;
}

async function submit(page: Page, item: Addition) {
    const { product_id, sellingMethod, qty, comment } = item;
    return page.evaluate(async (base, args) => {
        if (!location.href.startsWith(base) || typeof window.ajaxCall !== "function") return "not_sent";
        const reply = await Promise.race([
            window.ajaxCall("/cart/add", JSON.stringify({
                productCodePost: args.product_id,
                productCode: args.product_id,
                sellingMethod: args.sellingMethod,
                qty: args.qty,
                frontQuantity: args.qty,
                comment: args.comment ?? "",
                affiliateCode: "",
            }), () => {}, null, { openFrom: "SEARCH", recommendationType: "AUTOCOMPLETE_LIST" }),
            new Promise<never>((_, reject) => setTimeout(reject, 15000)),
        ]);
        // Classify the acknowledgement without exporting store HTML or console logs.
        if (typeof reply !== "string") return "unknown";
        const template = document.createElement("template");
        template.innerHTML = reply.trim();
        if (template.content.querySelector(".error, .alert-danger, [data-error]")) return "error";
        return template.content.firstElementChild?.matches("div[class]") ? "html" : "unknown";
    }, CONFIG.SHUFERSAL_BASE_URL, { product_id, sellingMethod, qty, comment }).catch(() => "interrupted");
}

export const registerAddToShufersalCartTool = (server: McpServer) => {
    // Remember the original baseline, even if the write loses its response.
    const attempts = new Map<string, { product_id: string, sellingMethod: string, qty: number, before: number }>();

    server.registerTool("add_to_shufersal_cart", {
        description: "Add an approved search result and verify the quantity change. Check uncertain results with get_cart before any new addition.",
        inputSchema,
    }, cartWrite(async (item: Addition, page) => {
        const { product_id, sellingMethod, qty, requestId } = item;
        const target = { product_id, sellingMethod, qty };
        const key = requestId ? "id:" + requestId : JSON.stringify([product_id, sellingMethod]);
        const prior = attempts.get(key);
        if (prior && (prior.product_id !== product_id || prior.sellingMethod !== sellingMethod || prior.qty !== qty)) {
            return result({ status: "not_sent", message: "Conflicting addition. Check get_cart and the original request ID." });
        }
        let before: number | undefined;
        let response = prior ? "recheck" : "not_sent";
        let refreshed = false;
        try {
            if (!prior) {
                const message = quantityError(page, product_id, sellingMethod, qty);
                if (message) return result({ status: "not_sent", message });
            }
            before = prior?.before ?? quantity(await readCart(page), item);
            // /cart/add replaces the line quantity. Sum weights in grams to avoid decimal drift.
            const scale = sellingMethod === "BY_WEIGHT" ? 1000 : 1;
            const combined = Math.round(before * scale) + Math.round(qty * scale);
            const expected = combined / scale;
            if (!prior) {
                if (!Number.isSafeInteger(combined)) {
                    return result({ status: "not_sent", message: "Combined quantity is too large." });
                }
                attempts.set(key, { ...target, before });
                response = await submit(page, { ...item, qty: expected });
                if (response === "not_sent") {
                    attempts.delete(key);
                    return result({ status: "not_sent", message: "Reopen Shufersal before adding." });
                }
            }
            refreshed = await refreshStore(page);
            const cart = await readCart(page);
            const after = quantity(cart, item);
            const verified = Math.abs(after - expected) < 1e-9 && after > before;
            if (!requestId && verified && !prior && response === "html") attempts.delete(key);
            return result({
                ...target, status: verified ? "verified" : "uncertain", response, refreshed,
                before, expected, after, total: cart.total, currency: cart.currency,
                ...(!verified && { message: "Check the difference in Chrome. Do not repeat the addition automatically." }),
            }, !verified);
        } catch {
            return result({
                ...target, status: before === undefined ? "not_sent" : "uncertain", response, refreshed, before,
                message: "Could not verify the cart. Check get_cart and Chrome before making another addition.",
            });
        }
    }));
};
