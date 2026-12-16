# Shufersal MCP behavior

These notes summarize Smarket's observations through 2026-12-16 and the original server at `686c086`. They describe the baseline. See the [plan](Plan.md) for proposed changes and the [README](../README.md) for configuration.

## Browser session

- The original server required `hasCreatedShoppingList: true`. On 2026-12-17 the fork opened the public storefront directly with `{}` in a fresh guest profile. The user signs in through Chrome. Offline checks confirmed both legacy flag values work and a local storage marker survived a Chrome restart with the same temporary profile.
- The tools share a page. Reading another site with `read_webpage_content` can leave `window.ajaxCall` unavailable. Reopen Shufersal before adding anything.
- An earlier Chrome session can lock the profile. Close only the window using that profile before relaunching. Login and cart contents have survived a relaunch. Check the cart before repeating a request.
- Another browser signed into the same account may show a different cart. Verify in the automated window.

## Search and quantities

Search defaults to 15 results. Match the product and category carefully. A search for בצל can include onion soup and onion rings. Recheck historical product IDs. Pass `code` as `product_id` and preserve `sellingMethod.code`. Prices are in ILS.

| Selling method | Order entry quantity | Order entry frontQuantity |
| --- | --- | --- |
| `BY_WEIGHT` | Grams | Kilograms |
| `BY_PACKAGE` | Package weight in grams | Package count |
| `BY_UNIT` | Unit count | Unit count |

These are observed order fields. Half a kilo of onions appeared as 500 and 0.5. On 2026-12-17 guest searches for בצל, עגבניות and תפוח returned eight weighted results across the three queries. Each had a numeric top-level `weightIncrement` of 500 grams. The storefront add script uses the same value for `qty` and `frontQuantity`. The fork sends kilograms in both fields for weighed items. Live checks confirmed half-kilo additions for new weighted lines.

## Cart verification

The original `add_to_shufersal_cart` treated a response beginning with `<div class` from `/cart/add` as success. The page could remain stale. The fork now opens the store again in the same tab and checks the product code and selling method through a fresh cart read. Response categories are diagnostic only. The error markup and interrupted responses have synthetic coverage only.

On 2026-12-17 a new 0.5 kg line was verified live. Reusing the request ID triggered a read without another add request. With a fresh ID, sending 0.5 kg on an existing 0.5 kg line left it unchanged. In a separate run, sending 1 kg on a 0.5 kg line produced 1 kg. Both returned HTML and the tool correctly reported `uncertain`. For these weighted lines, `/cart/add` behaved like an absolute quantity setter. Check the cart before any further change.

Reading `/online/he/cart/cartsummary` through the webpage tool exposed the count and total. Individual lines load through scripts. A matching total alone cannot verify the products or weights.

On 2026-12-17 Chrome loaded the cart with a GET to `/online/he/cart/load`. A fresh request without restore parameters returned an HTML fragment. The summary count matched the number of product lines, including when a line contained multiple units. The quantity input and `data-entry-qty` agreed in kilograms for weighed items and counts for units. The line price appears in `.miglog-prod-totalPrize`. The store total appears in `.miglog-cart-summary-totalprice`.

`get_cart` reads this fragment without refreshing the visible page. Confirm the active account in Chrome because a guest cart can also return a valid empty response. Package counts were verified live on 2026-12-17. Package weight is unknown.

Live checks on 2026-12-17 confirmed the same behavior for units and packages. Sending 2 on a line with 1 resulted in 2 for each. The fork now sends the combined quantity in both fields. A concurrent change between the read and the write can still be overwritten.

## Single-line edits

On 2026-12-17 the public storefront script read `data-entry-number` from the product element. Its quantity helper called `/cart/update` with `entryNumber`, `qty` and `sellingMethod` in the query and a form body containing `quantity`. The single-line delete handler used that helper with zero. The separate `/cart/remove` route clears the whole cart.

The fork compares product codes, selling methods and quantities independently of row order and entry numbers. Promotions can change prices, so the tool reports the fresh total separately. On 2026-12-17 live updates changed a weighted line from 1 to 2 to 0.5 kg, then removed it with zero. Chrome matched each read. During separate mixed-cart cleanup, two intermediate page comparisons did not match within six seconds. Fresh reads verified every removal and the remaining quantities. The final empty page matched after reload.

## Order history and privacy

After login, `/online/he/my-account/orders` exposes active and closed orders. For duplicate checks, extract only the order code, date, item count and total. The detail route ending in `/<code>` includes entries. The webpage tool converts content to Markdown, so escaped JSON may need unescaping before parsing.

Raw responses can contain addresses, phone numbers, card details and payment tokens. Never echo or commit them. Use synthetic examples for tests. Delivery can appear as a separate entry and deposits can affect line totals. Smarket handles order exports and service-line filtering.
