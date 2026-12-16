import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Page } from "puppeteer";
import { z } from "zod";
import { readCartEntries } from "../cart.js";
import { cartWrite, refreshStore, result } from "../cart-write.js";
import { CONFIG } from "../config.js";
import { quantityError } from "../quantities.js";

const inputSchema = {
    product_id: z.string().trim().min(1),
    sellingMethod: z.enum(["BY_UNIT", "BY_PACKAGE", "BY_WEIGHT"]),
    qty: z.number().finite().nonnegative().describe("Absolute kilograms, units or packages. Zero removes the line."),
    requestId: z.string().trim().min(1).max(128).optional().describe("Reuse for a read-only recheck of this edit."),
};
type Edit = z.infer<z.ZodObject<typeof inputSchema>>;
type Cart = Awaited<ReturnType<typeof readCartEntries>>;

function inspect(cart: Cart, item: Edit) {
    const others: string[] = [];
    let index = -1;
    for (const [i, line] of cart.lines.entries()) {
        if (line.code === item.product_id && line.sellingMethod === item.sellingMethod) {
            if (index !== -1) throw new Error("Ambiguous line");
            index = i;
        } else {
            others.push(JSON.stringify([line.code, line.sellingMethod, line.quantity]));
        }
    }
    return {
        quantity: cart.lines[index]?.quantity ?? 0,
        entry: cart.entryNumbers[index],
        others: JSON.stringify(others.sort()),
    };
}

async function update(page: Page, entry: number, item: Edit) {
    // The storefront's /cart/remove clears the entire cart. Single-line deletion is an update to zero.
    return page.evaluate(async (base, entryNumber, sellingMethod, qty) => {
        if (!location.href.startsWith(base) || typeof window.ajaxCall !== "function") return "not_sent";
        const params = new URLSearchParams({ entryNumber: String(entryNumber), qty: String(qty), sellingMethod });
        await Promise.race([
            window.ajaxCall("/cart/update?" + params, { quantity: qty }, () => {},
                "application/x-www-form-urlencoded; charset=UTF-8", {}),
            new Promise<never>((_, reject) => setTimeout(reject, 15000)),
        ]);
        return "received";
    }, CONFIG.SHUFERSAL_BASE_URL, entry, item.sellingMethod, item.qty).catch(() => "interrupted");
}

export function registerSetCartQuantityTool(server: McpServer) {
    const attempts = new Map<string, { target: string, before: number, others: string }>();
    server.registerTool("set_cart_quantity", {
        description: "Set an approved existing cart line to an absolute quantity or remove it with zero. Verify all line quantities and read the total.",
        inputSchema,
    }, cartWrite(async (item: Edit, page) => {
        const { product_id, sellingMethod, qty, requestId } = item;
        const target = { product_id, sellingMethod, expected: qty };
        const key = requestId ? "id:" + requestId : JSON.stringify([product_id, sellingMethod]);
        let attempt = attempts.get(key);
        if (attempt && attempt.target !== JSON.stringify(target)) {
            return result({ status: "not_sent", message: "Conflicting edit. Check get_cart and the original request ID." });
        }
        let response = attempt ? "recheck" : "not_sent";
        let refreshed = false;
        try {
            let cart = await readCartEntries(page);
            if (!attempt) {
                const { quantity: before, entry, others } = inspect(cart, item);
                if (before === qty) {
                    if (requestId) attempts.set(key, { target: JSON.stringify(target), before, others });
                    return result({ ...target, status: "verified", response: "unchanged", before, after: before,
                        total: cart.total, currency: cart.currency, otherLinesUnchanged: true }, false);
                }
                if (entry == null || cart.entryNumbers.filter(n => n === entry).length !== 1) {
                    return result({ status: "not_sent", message: "No unique cart entry for this product and selling method." });
                }
                const message = qty > 0 && quantityError(page, product_id, sellingMethod, qty);
                if (message) return result({ status: "not_sent", message });
                attempt = { target: JSON.stringify(target), before, others };
                attempts.set(key, attempt);
                response = await update(page, entry, item);
                if (response === "not_sent") {
                    attempts.delete(key);
                    return result({ status: "not_sent", message: "Reopen Shufersal before editing." });
                }
                refreshed = await refreshStore(page);
                cart = await readCartEntries(page);
            }
            const current = inspect(cart, item);
            const otherLinesUnchanged = current.others === attempt.others;
            const verified = current.quantity === qty && otherLinesUnchanged;
            if (verified && !requestId) attempts.delete(key);
            return result({
                ...target, status: verified ? "verified" : "uncertain", response, refreshed,
                before: attempt.before, after: current.quantity, otherLinesUnchanged, total: cart.total, currency: cart.currency,
                ...(!verified && { message: "Check the differences in get_cart and Chrome before another edit." }),
            }, !verified);
        } catch {
            return result({ ...target, status: attempt ? "uncertain" : "not_sent", response, refreshed,
                before: attempt?.before, message: "Could not verify a unique cart line. Check get_cart and Chrome." });
        }
    }));
}
