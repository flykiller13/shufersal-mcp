import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { ensureBrowser } from "../browser.js";
import { CONFIG } from "../config.js";

export const registerOpenShufersalTool = (server: McpServer) => {
	server.registerTool(
		"open_shufersal",
		{
			description: "Open Shufersal directly in the shared browser. Sign in manually if needed.",
			inputSchema: {
				hasCreatedShoppingList: z.boolean().optional().describe("Legacy flag, accepted and ignored.")
			}
		},
		async () => {
			try {
				const page = await ensureBrowser();
				await page.goto(CONFIG.SHUFERSAL_BASE_URL);

				return {
					content: [{
						type: "text",
						text: "Successfully opened Shufersal website.",
					}],
				};
			} catch (error) {
				return {
					content: [{
						type: "text",
						text: `Error opening Shufersal: ${(error as Error).message}`,
					}],
					isError: true,
				};
			}
		}
	);
};
