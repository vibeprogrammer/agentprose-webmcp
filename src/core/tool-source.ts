import { selectApi } from './webmcp';
import { nativeRun } from './native-run';

export interface InspectTool {
  name: string;
  title?: string | null;
  description?: string | null;
  inputSchema?: any;
  annotations?: any;
}
export interface ToolView {
  mode: string;
  tools: InspectTool[];
  run(t: InspectTool, input: any, opts?: { signal?: AbortSignal }): Promise<any>;
}

/** Chrome <155 returned a JSON string here; never clone the opaque Tool itself. */
export function inputSchema(tool: InspectTool): any {
  try {
    const schema = typeof tool.inputSchema === 'string' ? JSON.parse(tool.inputSchema) : tool.inputSchema;
    return schema && typeof schema === 'object' ? schema : {};
  } catch {
    return {};
  }
}

/** Keep native Tool identities in-realm. ToolSource starts empty and changes asynchronously. */
export function observeTools(update: (view: ToolView) => void, signal: AbortSignal): void {
  const w = window as any;
  const { api, kind } = selectApi();
  const direct = async () => {
    await w.AgentProse?.ready;
    if (signal.aborted) return;
    const inst = w.AgentProse?.instance;
    update({
      mode: 'agentprose direct registry (no browser discovery)',
      tools: inst?.tools || [],
      run: (t, i) => inst.call(t.name, i),
    });
  };
  if (kind === 'tool-manager' && typeof w.ToolSource === 'function') {
    try {
      const source = new w.ToolSource(window, { signal });
      const refresh = () => {
        if (!signal.aborted) update({ mode: 'WebMCP (ToolSource)', tools: Array.from(source.tools), run: (t, i, o) => nativeRun(undefined, t, i, o) });
      };
      source.addEventListener('change', refresh);
      signal.addEventListener('abort', () => source.removeEventListener('change', refresh), { once: true });
      refresh();
      return;
    } catch {
      // Registration may be present before discovery, or discovery disallowed in this context.
    }
  }
  if (kind !== 'tool-manager' && typeof api?.getTools === 'function' && typeof api?.executeTool === 'function') {
    let generation = 0;
    const refresh = async () => {
      const current = ++generation;
      try {
        const tools = await api.getTools();
        if (!signal.aborted && current === generation) update({ mode: `WebMCP (${kind}.modelContext)`, tools, run: (t, i, o) => nativeRun(api, t, i, o) });
      } catch {
        if (!signal.aborted && current === generation) void direct();
      }
    };
    api.addEventListener?.('toolchange', refresh);
    signal.addEventListener('abort', () => api.removeEventListener?.('toolchange', refresh), { once: true });
    void refresh();
    return;
  }
  void direct();
}
