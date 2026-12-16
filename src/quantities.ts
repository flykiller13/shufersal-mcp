import type { Page } from "puppeteer";
import type { SearchResultItem } from "./types.shufersal.js";

// Keep only the store's weight steps, scoped to the shared browser page.
const steps = new WeakMap<Page, Map<string, number>>();

export function rememberWeightSteps(page: Page, items: SearchResultItem[]) {
    const byCode = steps.get(page) ?? new Map<string, number>();
    for (const { code, sellingMethod, weightIncrement } of items) {
        if (sellingMethod.code !== "BY_WEIGHT") continue;
        if (weightIncrement != null && Number.isSafeInteger(weightIncrement) && weightIncrement > 0) {
            byCode.set(code, weightIncrement);
        } else {
            byCode.delete(code);
        }
    }
    steps.set(page, byCode);
}

export function quantityError(page: Page, code: string, method: string, qty: number) {
    if (method !== "BY_WEIGHT") {
        return Number.isSafeInteger(qty) && qty > 0 ? null : "Units and packages require a positive whole count.";
    }
    const step = steps.get(page)?.get(code);
    if (step === undefined) {
        // Preserve whole-kilogram orders until a missing-step policy is agreed.
        return Number.isSafeInteger(qty) && qty > 0 ? null :
            "Unknown weight increment. Search for this product before adding fractional kilograms.";
    }
    const grams = Math.round(qty * 1000);
    if (!Number.isSafeInteger(grams) || grams <= 0 || grams / 1000 !== qty || grams % step !== 0) {
        return `Enter kilograms in multiples of ${step} g.`;
    }
    return null;
}
