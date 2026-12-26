# Browser support

## Versioned WebMCP contracts (checked 26 December 2026)

WebMCP is an evolving Community Group draft, not a W3C Standard. Its latest draft, Chrome's published update guide and published polyfills currently describe different generations:

| Capability, in preference order | Contract | Verification |
|---|---|---|
| `window.toolManager.registerTool` | Latest CG draft: nested `naturalLanguageProperties`, input/output schemas and enum annotations; `ToolSource` discovery and `Tool.execute()` returning a value | **Native Chrome for Testing 162.0.8240.0 Canary**, experimental web-platform features enabled; contract fixtures for both registration option placements |
| `document.modelContext.registerTool` | Chrome's published updates and `@w3c/webmcp-polyfill` 0.2.2: flat descriptors, boolean annotations where supported, registration `AbortSignal`; `getTools()` / `executeTool()` | **Native Chrome for Testing 157.0.8103.78**, plus **162.0.8240.0 with v2 disabled**, and real published W3C polyfill 0.2.2 in unflagged Chromium |
| `navigator.modelContext.registerTool` | Historical Chrome/polyfill fallback, unless `legacy: false`; supports registration signals, returned unregister handles and pre-signal `unregisterTool(name)` | Mocked historical globals; historical native Chrome binaries not tested |
| No usable API, polyfill enabled | Pinned MCP-B 6.0.3 after page load, SRI-protected; no injection over a usable registration API | Real unflagged Chromium, including Cloud-style sibling paths, tamper rejection and blocked loading |
| Polyfill off/blocked | No registration; `instance.call()` remains available | Unit and real browser tests |

Only one root is selected. Validation, duplicate-name and security failures are recorded per tool in `ready.failed`; they never trigger a downgrade or another registration attempt. Existing mode values remain `native`, `legacy`, `none`. A document polyfill also reports `native`: this label proves neither native provenance nor an AI-agent connection.

### Why the v2 options appear twice

The [live CG draft at 33c77fa, 24 December](https://github.com/webmachinelearning/webmcp/blob/33c77fa7c2a20c1fec95dfae0eb287041d5b7980/index.bs) puts `signal`, `exposedToOrigins` and `composedUnderAncestorOrigins` in the second `ToolManagerRegisterToolOptions` argument. [Chromium main at 9630e282, 26 December](https://chromium.googlesource.com/chromium/src/+/9630e28220c960b15b666266a106a69a1a560841/third_party/blink/renderer/core/script_tools/tool_manager_tool.idl) instead places those members inside the first dictionary.

The v2 adapter supplies the same options in **both** locations in a single call. WebIDL ignores unknown dictionary members and extra arguments. This supports both contracts without UA sniffing, double registration or a security-error retry. The document/navigator paths still use the historical second argument only.

## Using the W3C Open Source polyfill

The [w3c-oss/webmcp-polyfill](https://github.com/w3c-oss/webmcp-polyfill) package is **`@w3c/webmcp-polyfill`**, not `@mcp-b/webmcp-polyfill`. Its latest published version checked today is **0.2.2**, matching upstream commit [6453549](https://github.com/w3c-oss/webmcp-polyfill/tree/6453549bc30cf05c9e52fe0cb17be27badcfd495). It installs `document.modelContext`, not `navigator.modelContext` or `window.toolManager`.

For a bundler, install it **before** creating agentprose tools:

```ts
if (isSecureContext && !('modelContext' in document)) {
  await import('@w3c/webmcp-polyfill/auto');
}
const { createAgentTools } = await import('agentprose');
const instance = createAgentTools();
```

For script tags, self-host the package's standalone `dist/polyfill.js` and preload it before agentprose, or use `data-polyfill="/assets/webmcp-polyfill.js"` on the agentprose tag. Do not use the package's ESM `dist/auto.js` as a classic script. A configured polyfill URL may also be supplied as `{src, integrity}` through the JavaScript API.

Both preinstalled detection and explicit custom-URL loading are tested against the **actual npm 0.2.2 standalone file**, including discovery of opaque Tool objects, execution, output schemas, inspector controls, `toolchange` updates and abort-based cleanup. No MCP-B download occurs in either case. Cross-origin frames and actual browser-agent connectivity were not exercised.

The default automatic download remains pinned MCP-B **6.0.3**, with its existing integrity hash and desktop-relay behavior unchanged. This release adds W3C interoperability; it does not silently replace that separate integration with another package.

## Descriptors and results

The public `ToolDefinition` stays flat and compatible. Optional `outputSchema` is forwarded; old custom tools without it get `{}`. Built-in schemas describe JSON success values, domain errors and `{error: 'tool_failed', message}`. Callbacks return values, not manually stringified JSON. Browser schema enforcement is not assumed.

For v2, enum annotation inputs (`effectHint`, `outputTrustHint`, `audienceHint`) take precedence over old booleans. Old consequential true maps to consequential, otherwise read-only true to none; untrusted true maps to untrusted. False/absent hints mean unknown, not trusted/modifies. Boolean annotations and `debugging` are emitted for document/navigator implementations. Hints do not grant permission or enforce consent.

Current Chromium's legacy [ModelContextTool dictionary](https://chromium.googlesource.com/chromium/src/+/9630e28220c960b15b666266a106a69a1a560841/third_party/blink/renderer/core/script_tools/model_context_tool.idl) has removed annotations entirely. With v2 explicitly disabled, native Canary 162 accepts and executes document tools but returns `annotations: null`. The inspector tolerates this and does not invent read-only badges. The normal v2 path and W3C polyfill retain the corresponding hints.

`Tool.execute()` results are values: `"123"` remains a string. Only `executeTool()`'s JSON-text results are decoded. The historical string-input retry requires a TypeError whose message **starts with** `Failed to parse input`; other execution failures are never replayed.

[Chrome's updates](https://developer.chrome.com/docs/ai/webmcp/updates), last updated 14 December, describe Chrome 160's opaque Tool objects: read getters explicitly, do not spread, stringify, structured-clone or transport the Tool itself across Playwright's boundary. The inspector keeps each original Tool in its realm, accepts null schema/annotations, and also parses pre-155 JSON-string input schemas. Opaque Tool behavior is additionally exercised by the real W3C polyfill and current native v2.

## Lifecycle and visibility

- Registration abort removes discovery but does not abort in-flight execution. Invocation options/signals are forwarded separately. Built-in fetch cancellation is not yet end-to-end.
- Initialization calls `waitForToolsUntil(ready)` when supported, including before script-tag async bootstrap. Browser timing cutoffs still apply; late loading cannot guarantee first-snapshot readiness.
- `ToolSource.tools` starts empty and changes asynchronously. The inspector observes additions/replacements/removals and stops observing when removed/unloaded. Document/navigator discovery listens for `toolchange`; absent discovery uses agentprose's direct registry.
- `exposedToOrigins` wins over its public alias `exposedTo`. The adapter emits the selected generation's spelling, with same-origin defaults. No wildcard access is added.
- `composedUnderAncestorOrigins` is v2-only and separate from document-to-document exposure. Browser-agent frame composition additionally depends on the embedder's `tool-composition` policy; historical document implementations use the `tools` policy. Permission errors never cause a fallback registration.
- HTTPS/localhost is required. No origin trial, external assistant, cross-origin frame/Permissions Policy path or pre-155 native Chrome binary was tested. Polyfills supply a page API, not a browser's AI agent.

See [security](security.md#the-mcp-b-polyfill) and the [desktop bridge tutorial](tutorials/mcp-b-claude-desktop.md).
