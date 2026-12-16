# Shufersal MCP Server

A Model Context Protocol server that provides automated shopping capabilities for the Shufersal website using Puppeteer. This server enables LLMs to interact with Shufersal's online shopping platform, search for products, create shopping lists, and add items to your cart.

## Key Features

- **Product Search**: Search Shufersal's product catalog, logged in user will get personalized results 
- **Cart Management**: Read cart lines, add products, set quantities and remove individual lines
- **Browser Automation**: Seamless interaction with the Shufersal website
- **Shopping List Management**: Create structured shopping lists from web links (e.g. recipe links)
- **Console Monitoring**: Track console logs from the browser automation (for debugging)

## Workflow

1. Call `open_shufersal` with `{}`. A shopping list is optional.
2. Sign in through the visible Chrome window if needed. Check the current cart with `get_cart`.
3. Use `search_shufersal` to find products.
4. **Add to Cart** — After approval, use `add_to_shufersal_cart` with a unique `requestId` for each addition. Check uncertain results with `get_cart` and Chrome before deciding whether another addition is needed.

## Components

### Tools

- **open_shufersal**
  - Opens the storefront in the shared browser. Takes no required arguments.
  - Older clients can still pass `hasCreatedShoppingList`. Both boolean values are accepted and ignored.

- **search_shufersal**
  - Search for products on Shufersal website (results sorted by purchase history)
  - Input: `query` (string): Product search query (e.g., 'milk', 'bread', 'tomatoes')
  - For weighted products, `weightIncrement` gives the step in grams. Search in the same browser session before adding fractional weights. The server remembers the step by product code.

- **get_cart**
  - Takes no arguments. Open Shufersal and confirm you're signed in first. The tool reads the current browser session, which can also be a guest session.
  - Returns JSON with `lines`, `total` and `currency` (ILS). Each line includes `code`, `name`, `sellingMethod`, `quantity`, `unit` (kg, unit or package), `weightGrams` (null for counts) and `linePrice`.
  - An empty cart has zero lines and zero total. An MCP error means the cart is unknown. Check Chrome before retrying a write.

- **set_cart_quantity**
  - After approval, pass `product_id` (the line's `code`), `sellingMethod` and the desired final `qty`. Use `0` to remove that line. Positive quantities follow the same weight and whole-count rules as additions. Search first for fractional weights.
  - For example, to change a 0.5 kg line to 1 kg, pass `qty: 1`. A positive target requires an existing line. Removing an absent line or requesting the current quantity succeeds without a write.
  - Supply a unique optional `requestId` per edit. Reusing it with identical inputs only rechecks the original result during this server session. Without an ID, an uncertain edit blocks further writes for that product and method through this tool until verified or a new ID is supplied.
  - Check `before`, `expected`, `after`, `otherLinesUnchanged` and the fresh store `total`. A changed quantity on another line makes the result `uncertain`. Check `get_cart` and Chrome before approving any further write.

- **add_to_shufersal_cart**
  - Search first, then pass the amount to add. The server reads the current line and sends the combined quantity to Shufersal. For example, adding 1 kg to 0.5 kg requests a final 1.5 kg. Avoid editing the same line in Chrome while an addition is in progress.
  - Inputs:
    - `product_id` (string): Product ID from search results
    - `sellingMethod` (string): Selling method from search results
    - `qty` (number): Positive whole counts for units and packages. For `BY_WEIGHT`, use kilograms in multiples of the searched step. A 500 g step permits `0.5`, `1` and `1.5`. Without a known step, only whole kilograms currently pass validation.
    - `comment` (string, optional): Optional comment for the product
    - `requestId` (string, optional): Reuse the same ID and inputs for a retry. After an attempted write, the same ID only rechecks the cart against the original quantity. IDs are kept in memory until the server exits.
  - The tool returns `verified` when the requested increase matches the fresh cart line. Compare `before`, `expected`, `after` and the store `total`. If `refreshed` is false, reopen Shufersal to refresh Chrome.
  - `not_sent` and `uncertain` are MCP errors. After a restart or a lost tool reply, check the cart before sending any new request. Without an ID, repeating a confirmed add can add again. After an uncertain write or an interrupted store response without an ID, the same product and method only trigger a recheck. Use a fresh ID for a separately approved addition.

#### Extra Tools for paste a recipe link

- **read_webpage_content**
  - Read and convert webpage content to markdown format
  - Input: `url` (string): URL of the webpage to read

- **create_shopping_list_table**
  - Create a shopping list table in markdown format from recipe ingredients
  - Input: `recipe` (array): Array of recipe ingredients with name, quantity, unit of measure, and optional brand


### Resources

The server provides access to:

1. **Console Logs** (`console://logs`)
   - Browser console output in text format
   - Includes all console messages from the browser automation

## Configuration

Use Node.js 22.12.0 or newer for Puppeteer 26. Run `npm ci` and `npm run build` from the repository root. Configure your MCP client with absolute paths. This Windows example assumes Node is on PATH.

```json
{
  "mcpServers": {
    "shufersal": {
      "command": "node",
      "args": ["C:/CodingProjects/shufersal-mcp/dist/src/index.js"],
      "env": {
        "PUPPETEER_USER_DATA_DIR": "C:/CodingProjects/shufersal-mcp/puppeteer-user-data"
      }
    }
  }
}
```

The profile defaults to `./puppeteer-user-data` relative to the server working directory. Set `PUPPETEER_USER_DATA_DIR` to reuse the same profile across clients. The server ignores `--user-data-dir`.

The packaged `shufersal-mcp` command and the local configuration above use the same compiled entry point, `dist/src/index.js`. Close the previous Chrome session before another server opens the same profile.

See [known behavior](Docs/ShufersalMCP.md) for session and quantity limitations and [the fork plan](Docs/Plan.md) for upcoming changes.

## Security Notice

**IMPORTANT**: This tool automates browser interactions with the Shufersal website and stores browser data locally. Please be aware:

- Browser session data is stored in `./puppeteer-user-data/` (excluded from git)
- If you log into Shufersal during first use, the tool will save your session data in the user data directory
- Only use this tool with trusted MCP clients

## Development

### Building

```bash
npm run build
```

### Development Mode

```bash
npm run watch
```

### Linting

```bash
npm run lint
npm run lint:fix
```

## License

This MCP server is licensed under the MIT License. This means you are free to use, modify, and distribute the software, subject to the terms and conditions of the MIT License.
