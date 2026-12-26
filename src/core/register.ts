import type { Config, ToolCallEvent, ToolDefinition } from './types';
import { addScript } from './script';
import { selectApi, descriptor, registrationOptions } from './webmcp';

export type Mode = 'native' | 'legacy' | 'none';

export interface Registration {
  mode: Mode;
  registered: string[];
  failed: { name: string; error: string }[];
  unregister(): void;
}

const sid = Math.random().toString(36).slice(2, 10);

/**
 * The analytics beacon (v2). Never carries post content: tool, outcome, latency, page, the search
 * query (≤200 chars), the result count, the citation verdict, the post URL argument, and a random
 * per-page-load id so a dashboard can group one agent session's calls. Nothing is stored in the browser.
 */
export function beacon(ev: ToolCallEvent, input: any, result: any, cfg: Pick<Config, 'analyticsKey'>) {
  const i = input || {};
  const r = result && typeof result === 'object' ? result : {};
  const n = Array.isArray(r.results) ? r.results.length : Array.isArray(r.items) ? r.items.length : undefined;
  return {
    v: 2,
    key: cfg.analyticsKey,
    tool: ev.tool,
    ok: ev.ok,
    ms: ev.ms,
    page: ev.page,
    query: typeof i.query === 'string' ? i.query.slice(0, 200) : undefined,
    n,
    found: typeof r.found === 'boolean' ? r.found : undefined,
    post: typeof i.url === 'string' ? i.url.slice(0, 500) : undefined,
    err: ev.error ? String(ev.error).slice(0, 100) : undefined,
    sid,
  };
}

/** Wraps execute with timing, error capture and the analytics hook. Errors become structured results. */
export function instrument(t: ToolDefinition, cfg: Config): ToolDefinition {
  return {
    ...t,
    execute: async (input: any, opts?: { signal?: AbortSignal }) => {
      const t0 = Date.now();
      let ok = true;
      let error: string | undefined;
      let result: any;
      try {
        const r = (result = await t.execute(input || {}, opts));
        if (r && typeof r === 'object' && 'error' in (r as any)) {
          ok = false;
          error = String((r as any).error);
        }
        return r;
      } catch (e: any) {
        ok = false;
        error = e?.message || String(e);
        return { error: 'tool_failed', message: error };
      } finally {
        const ev: ToolCallEvent = { tool: t.name, args: input, ok, ms: Date.now() - t0, error, page: typeof location !== 'undefined' ? location.href : '' };
        try {
          cfg.onToolCall?.(ev);
          document.dispatchEvent(new CustomEvent('agentprose:call', { detail: ev }));
          if (cfg.analytics) navigator.sendBeacon?.(cfg.analytics, JSON.stringify(beacon(ev, input, result, cfg)));
        } catch {
          /* never let analytics break a tool */
        }
      }
    },
  };
}

/**
 * Registers once on the newest available capability. Validation/security failures are reported,
 * never replayed on an older API. Registration abort is separate from execution cancellation.
 */
export async function register(tools: ToolDefinition[], cfg: Config): Promise<Registration> {
  const { api, kind } = selectApi(cfg.legacy !== false);
  const mode: Mode = kind === 'none' ? 'none' : kind === 'navigator' ? 'legacy' : 'native';
  const ac = new AbortController();
  const out: Registration = { mode, registered: [], failed: [], unregister: () => ac.abort() };
  if (!api) return { ...out, mode: 'none' };
  const handles: any[] = [];
  let stopped = false;
  out.unregister = () => {
    if (stopped) return;
    stopped = true;
    ac.abort();
    handles.forEach(({ handle, name }) => {
      try {
        if (typeof handle?.unregister === 'function') handle.unregister();
        else if (kind === 'navigator') api.unregisterTool?.(name);
      } catch {
        /* already gone */
      }
    });
  };
  await Promise.all(
    tools.map(async (t) => {
      try {
        const def = descriptor(t, kind);
        const options = registrationOptions(cfg, kind, ac.signal);
        // Live CG draft: second options dictionary. Gated Chromium WebMCPv2:
        // those members are currently inline on ToolManagerTool. WebIDL ignores
        // unknown dictionary members / extra arguments. One call supports both;
        // never retry after permission or validation failures.
        const h = await api.registerTool(kind === 'tool-manager' ? { ...def, ...options } : def, options);
        handles.push({ handle: h, name: t.name });
        out.registered.push(t.name);
      } catch (e: any) {
        out.failed.push({ name: t.name, error: e?.name ? `${e.name}: ${e.message}` : String(e) });
      }
    }),
  );
  if (cfg.debug) console.info('[agentprose]', mode, out.registered, out.failed);
  return out;
}

/**
 * Loads a polyfill script and resolves once a usable registration API exists, the script fails, or 10 s pass.
 * `integrity` (an SRI hash) makes the browser refuse the file unless it is exactly the expected one.
 */
export function loadPolyfill(src: string, integrity?: string, legacy = true): Promise<boolean> {
  return new Promise((resolve) => {
    if (selectApi(legacy).api) return resolve(true);
    const done = () => resolve(!!selectApi(legacy).api);
    addScript(src, done, integrity);
    setTimeout(done, 1e4);
  });
}
