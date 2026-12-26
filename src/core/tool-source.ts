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
  let generation = 0;
  const direct = async (current = generation, unregisteredOnly = false) => {
    await w.AgentProse?.ready;
    const inst = w.AgentProse?.instance;
    const registration = await inst?.ready;
    if (signal.aborted || current !== generation || (unregisteredOnly && registration?.mode !== 'none')) return;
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
        const current = ++generation;
        if (signal.aborted) return;
        const tools: InspectTool[] = Array.from(source.tools);
        update({ mode: 'WebMCP (ToolSource)', tools, run: (t, i, o) => nativeRun(undefined, t, i, o) });
        if (!tools.length) void direct(current, true);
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
    const refresh = async () => {
      const current = ++generation;
      try {
        const tools = await api.getTools();
        if (!signal.aborted && current === generation) {
          update({ mode: `WebMCP (${kind}.modelContext)`, tools, run: (t, i, o) => nativeRun(api, t, i, o) });
          if (!tools.length) void direct(current, true);
        }
      } catch {
        if (!signal.aborted && current === generation) void direct(current);
      }
    };
    api.addEventListener?.('toolchange', refresh);
    signal.addEventListener('abort', () => api.removeEventListener?.('toolchange', refresh), { once: true });
    void refresh();
    return;
  }
  void direct();
}
