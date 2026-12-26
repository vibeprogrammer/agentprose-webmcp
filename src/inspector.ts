/**
 * agentprose inspector: a floating panel that lists the WebMCP tools on the page and runs them.
 * Loads with ?agentprose-inspect in the URL, data-inspector on the script tag, or this file directly.
 * Observes ToolSource/Tool.execute where present, then historical modelContext discovery,
 * otherwise agentprose's direct registry. Native Tool objects never cross realms.
 */
import { observeTools, inputSchema, type ToolView } from './core/tool-source';

const w = window as any;

const CSS = `
:host{all:initial}
*{box-sizing:border-box;font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif}
.btn{position:fixed;right:16px;bottom:16px;z-index:2147483646;background:#111827;color:#fff;border:0;border-radius:999px;padding:10px 16px;font-size:14px;font-weight:600;box-shadow:0 6px 24px rgba(0,0,0,.25);cursor:pointer}
.panel[hidden]{display:none}
.panel{position:fixed;right:16px;bottom:68px;z-index:2147483647;width:min(400px,calc(100vw - 32px));max-height:min(72vh,720px);display:flex;flex-direction:column;background:#fff;color:#111827;border:1px solid #e5e7eb;border-radius:14px;box-shadow:0 12px 48px rgba(0,0,0,.25);overflow:hidden;font-size:13px}
header{padding:12px 14px;border-bottom:1px solid #e5e7eb;background:#f9fafb}
header b{font-size:14px}
.mode{color:#6b7280;margin-top:4px;line-height:1.35}
.list{overflow:auto;padding:8px}
details{border:1px solid #e5e7eb;border-radius:10px;margin:6px 0;background:#fff}
summary{cursor:pointer;padding:9px 11px;list-style:none;display:flex;gap:8px;align-items:center}
summary::-webkit-details-marker{display:none}
code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px}
.name{font-weight:600}
.ro{margin-left:auto;font-size:10px;color:#065f46;background:#d1fae5;border-radius:6px;padding:2px 6px}
.body{padding:0 11px 11px}
.desc{color:#374151;line-height:1.45;margin:0 0 8px}
label{display:block;margin:6px 0 2px;color:#374151;font-size:12px}
input,select{width:100%;padding:7px 8px;border:1px solid #d1d5db;border-radius:8px;font-size:13px}
.run{margin-top:9px;background:#2563eb;color:#fff;border:0;border-radius:8px;padding:8px 12px;font-weight:600;cursor:pointer}
pre{margin:8px 0 0;max-height:280px;overflow:auto;background:#0b1020;color:#e5e7eb;border-radius:8px;padding:10px;font-size:11.5px;line-height:1.45;white-space:pre-wrap;word-break:break-word}
.ms{color:#6b7280;font-size:11px;margin-top:4px}
`;

function field(name: string, s: any, required: boolean): string {
  const id = 'f-' + name;
  const label = `<label for="${id}"><code>${name}</code>${required ? ' *' : ''} ${s.description ? '— ' + esc(s.description) : ''}</label>`;
  if (s.enum) return label + `<select id="${id}" name="${name}"><option value=""></option>${s.enum.map((v: string) => `<option>${esc(v)}</option>`).join('')}</select>`;
  return label + `<input id="${id}" name="${name}" ${s.type === 'integer' || s.type === 'number' ? 'type="number"' : ''} placeholder="${s.type || 'string'}">`;
}

function esc(s: string): string {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
}

export async function mount(open = false): Promise<void> {
  if (document.getElementById('agentprose-inspector')) return;
  const host = document.createElement('div');
  host.id = 'agentprose-inspector';
  const root = host.attachShadow({ mode: 'open' });
  document.body.appendChild(host);
  const ac = new AbortController();
  const removal = new MutationObserver(() => {
    if (!host.isConnected) ac.abort();
  });
  removal.observe(document.body, { childList: true });
  ac.signal.addEventListener('abort', () => removal.disconnect(), { once: true });
  window.addEventListener('pagehide', (e) => { if (!e.persisted) ac.abort(); }, { signal: ac.signal });
  // A constructed stylesheet is not inline CSS, so a strict CSP (style-src 'self', no 'unsafe-inline') does not
  // block it the way it blocks a <style> element. Browsers without adoptedStyleSheets get the <style> as before.
  let style = `<style>${CSS}</style>`;
  try {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(CSS);
    root.adoptedStyleSheets = [sheet];
    style = '';
  } catch {
    /* keep the <style> fallback */
  }
  let expanded = open;
  root.innerHTML = `${style}<button class="btn" aria-expanded="${expanded}">🔌 Agent tools (0)</button>
    <div class="panel" ${expanded ? '' : 'hidden'} role="dialog" aria-label="WebMCP tools on this page">
      <header><b>WebMCP tools on this page</b><div class="mode"></div></header>
      <div class="list"></div></div>`;
  const btn = root.querySelector('.btn') as HTMLButtonElement;
  const panel = root.querySelector('.panel') as HTMLElement;
  btn.onclick = () => {
    expanded = !expanded;
    panel.hidden = !expanded;
    btn.setAttribute('aria-expanded', String(!panel.hidden));
  };
  const list = root.querySelector('.list')!;
  const rows = new Map<string, { key: string; row: HTMLDetailsElement }>();
  const render = (src: ToolView) => {
    btn.textContent = `🔌 Agent tools (${src.tools.length})`;
    root.querySelector('.mode')!.textContent = src.mode;
    const names = new Set(src.tools.map((t) => t.name));
    for (const [name, entry] of rows) if (!names.has(name)) {
      entry.row.remove();
      rows.delete(name);
    }
    src.tools.forEach((t, index) => {
      const schema = inputSchema(t);
      const props = schema.properties || {};
      const req: string[] = schema.required || [];
      const key = JSON.stringify([t.description, schema, t.annotations]);
      let entry = rows.get(t.name);
      if (entry && entry.key !== key) {
        entry.row.remove();
        entry = undefined;
      }
      if (!entry) {
        const row = document.createElement('details');
        row.dataset.tool = t.name;
        row.innerHTML = `<summary><code class="name">${esc(t.name)}</code>${t.annotations?.effectHint === 'none' || (!t.annotations?.effectHint && t.annotations?.readOnlyHint) ? '<span class="ro">read-only</span>' : ''}</summary>
          <div class="body"><p class="desc">${esc(t.description || '')}</p><form>${Object.entries(props).map(([k, s]) => field(k, s, req.includes(k))).join('')}<button class="run" type="submit">Run ${esc(t.name)}</button></form><div class="out"></div></div>`;
        entry = { key, row };
        rows.set(t.name, entry);
      }
      const d = entry.row;
      if (list.children[index] !== d) list.insertBefore(d, list.children[index] || null);
      const form = d.querySelector('form')!;
      form.onsubmit = async (e) => {
        e.preventDefault();
        const input: Record<string, unknown> = {};
        new FormData(form).forEach((v, k) => {
          if (v === '') return;
          const s = inputSchema(t).properties?.[k];
          input[k] = s?.type === 'integer' || s?.type === 'number' ? Number(v) : v;
        });
        const out = d.querySelector('.out')!;
        out.innerHTML = '<div class="ms">running…</div>';
        const t0 = performance.now();
        try {
          const r = await src.run(t, input);
          out.innerHTML = `<pre>${esc(JSON.stringify(r, null, 2))}</pre><div class="ms">${Math.round(performance.now() - t0)} ms · ${esc(JSON.stringify(input))}</div>`;
        } catch (err: any) {
          out.innerHTML = `<pre>${esc(err?.name ? `${err.name}: ${err.message}` : String(err))}</pre>`;
        }
      };
    });
  };
  observeTools(render, ac.signal);
}

(w.AgentProse ||= { adapters: {} }).inspect = mount;
// Opened automatically only where there is room for it beside the page.
const auto = (document.currentScript as HTMLScriptElement | null)?.dataset.open !== undefined && matchMedia('(min-width: 1560px)').matches;
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => mount(auto));
else mount(auto);
