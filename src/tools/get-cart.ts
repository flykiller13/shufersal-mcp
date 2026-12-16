import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { browserState } from "../browser.js";
import { CONFIG } from "../config.js";
import { readCart } from "../cart.js";

export function registerGetCartTool(server: McpServer) {
	server.registerTool("get_cart", {
		description: "Read fresh cart lines and the store total in ILS from the open Shufersal session.",
		inputSchema: {},
		annotations: { readOnlyHint: true },
	}, async () => {
		try {
			const page = browserState.page;
			const base = CONFIG.SHUFERSAL_BASE_URL;
			if (!page || page.isClosed() || !page.url().startsWith(base)) {
				return {
					isError: true,
					content: [{ type: "text", text: "Use open_shufersal and sign in before reading the cart." }],
				};
			}
			const cart = await readCart(page);
			return { content: [{ type: "text", text: JSON.stringify(cart) }] };
		} catch {
			return {
				isError: true,
				content: [{ type: "text", text: "Could not verify the cart. Check the session and cart in Chrome before retrying." }],
			};
		}
	});
}
