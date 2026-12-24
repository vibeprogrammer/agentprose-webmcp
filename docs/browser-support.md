# Browser support

## API generations (24 December 2026)

The authoritative implementation changes are [Chrome's updates](https://developer.chrome.com/docs/ai/webmcp/updates); the newer intended shape is the [W3C CG draft](https://webmachinelearning.github.io/webmcp/). The draft is not a W3C Standard and browser availability varies.

| Capability, in preference order | Registration / consumption | Evidence |
|---|---|---|
| `window.toolManager.registerTool` | Nested natural-language metadata, required input/output schemas, enum annotations, registration abort; inspector observes `new ToolSource(window, {signal})`, listens for asynchronous `change` and calls the actual `Tool.execute()` | Unit and browser contract fixtures, **not native newest-browser verification** |
| `document.modelContext.registerTool` | Flat descriptor, boolean annotations, `AbortSignal`; old `getTools` / `executeTool` | Real Chrome for Testing 157.0.8103.78 with `--enable-experimental-web-platform-features`, 24 December 2026 |
| `navigator.modelContext.registerTool` | Flat descriptor, returned unregister handles; `legacy: false` disables this path | Mocked globals |
| No usable API, polyfill enabled | Pinned MCP-B 6.0.3 after load, SRI-protected; no injection over any usable registration root | Unflagged Chromium, real polyfill, including Cloud-style sibling paths, tamper rejection and blocked loading |
| Polyfill off/blocked | No registration; `instance.call()` remains available | Unit and real browser tests |

Only one root is selected. Validation, duplicate-name and security failures are recorded per tool in `ready.failed`; they never trigger a downgrade. Existing mode values stay `native`, `legacy`, `none`. A document polyfill also reports `native`: that label proves neither native provenance nor an AI-agent connection. No origin-trial token or external desktop/browser assistant was exercised for this migration.

## Descriptors and results

The public `ToolDefinition` stays flat and compatible. Optional `outputSchema` is forwarded; old custom tools without it get `{}` (permissive, not shape-specific validation). Built-in schemas describe JSON success values, domain errors and `{error: 'tool_failed', message}`. Callbacks still return values, not manually stringified JSON. Browser schema enforcement is not assumed.

Enum annotation inputs (`effectHint`, `outputTrustHint`, `audienceHint`) take precedence over old booleans. Old consequential true maps to consequential, otherwise read-only true to none; untrusted true maps to untrusted; false/absent hints map to unknown, not trusted/modifies. Built-in content tools target the user and are read-only/untrusted by default; opt-in navigation modifies state. Hints do not grant permission, guarantee safety or enforce consent.

New `Tool.execute` results are values: the string `"123"` remains a string. Only historical `executeTool` results are decoded as JSON text when possible. The historical input-string retry is limited to a TypeError explicitly reporting `Failed to parse input`, rather than replaying arbitrary TypeErrors after side effects.

Chrome 160 returns opaque Tool interface objects: do not spread, stringify, structured-clone or return those objects across Playwright's boundary. Extract `{name: tool.name, ...}` **inside** `page.evaluate`, and keep the actual object in that realm for invocation. Null schemas/annotations are allowed. Chrome 160 itself was not available for verification; nonenumerable-getter fixtures cover the transport hazard.

## Lifecycle and visibility

- Registration abort removes discovery but does not abort in-flight execution. Invocation options/signals are forwarded separately. Built-in fetch cancellation is not yet end-to-end.
- Initialization calls `waitForToolsUntil(ready)` when the selected API supports it. The browser controls timeouts; late script loading cannot guarantee first-snapshot readiness.
- `ToolSource.tools` starts empty and updates on `change`; the inspector observes replacements/removals and aborts when removed/unloaded. No registration is repeated to obtain discovery.
- `exposedToOrigins` wins over its public alias `exposedTo`. The adapter emits new or old spelling, with same-origin defaults. No wildcard access is added.
- `composedUnderAncestorOrigins` is latest-only and **separate** from exposure to other web documents. New browser-agent frame composition also requires the embedder's `allow="tool-composition"` policy. Historical document builds use `allow="tools"`. No fallback bypass occurs after permission errors.
- Secure contexts (HTTPS/localhost) are required. Preview dictionary members cannot all be individually feature-detected: unknown fields may be ignored by intermediate implementations. Cross-origin frames/policies, native latest-draft, origin trials and Chrome 160 must be tested in their target browser before claiming support there.

The polyfill pin/SRI and desktop relay are unchanged. A polyfill is only a compatible page API; see [security](security.md#the-mcp-b-polyfill) and the [desktop bridge tutorial](tutorials/mcp-b-claude-desktop.md).
