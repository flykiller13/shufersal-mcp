import assert from "node:assert/strict";
import test from "node:test";
import process from "node:process";
import { readFile } from "node:fs/promises";
import { fileURLToPath, URL } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

test("Smarket can discover tools through the built stdio entry point", { timeout: 10000 }, async () => {
    const { bin } = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
    assert.equal(bin["shufersal-mcp"], "dist/src/index.js");
    const client = new Client({ name: "offline-test", version: "1" });
    const transport = new StdioClientTransport({
        command: process.execPath,
        args: [fileURLToPath(new URL("../" + bin["shufersal-mcp"], import.meta.url))],
    });
    try {
        await client.connect(transport);
        const { tools } = await client.listTools();
        const names = tools.map(tool => tool.name);
        for (const name of ["open_shufersal", "search_shufersal", "get_cart", "add_to_shufersal_cart", "set_cart_quantity"]) {
            assert.ok(names.includes(name), name);
        }
        assert.equal(tools.find(tool => tool.name === "get_cart").annotations.readOnlyHint, true);
        const open = tools.find(tool => tool.name === "open_shufersal").inputSchema;
        assert.equal(open.properties.hasCreatedShoppingList.type, "boolean");
        assert.ok(!open.required?.includes("hasCreatedShoppingList"));
        const qty = tools.find(tool => tool.name === "add_to_shufersal_cart").inputSchema.properties.qty;
        assert.equal(qty.exclusiveMinimum, 0);
        const result = await client.callTool({ name: "get_cart", arguments: {} });
        assert.equal(result.isError, true);
        assert.match(result.content[0].text, /open_shufersal/);
    } finally {
        await client.close();
    }
});
