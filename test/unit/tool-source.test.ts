import { afterEach, describe, expect, it, vi } from 'vitest';
import { observeTools } from '../../src/core/tool-source';
import { createAgentTools } from '../../src/index';
import { staticAdapter } from '../../src/adapters/generic';

const w = window as any;
const d = document as any;
const controllers: AbortController[] = [];
const flush = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
function observe() {
  const ac = new AbortController();
  controllers.push(ac);
  const update = vi.fn();
  observeTools(update, ac.signal);
  return update;
}
afterEach(() => {
  controllers.splice(0).forEach((ac) => ac.abort());
  delete w.AgentProse; delete w.toolManager; delete w.ToolSource; delete d.modelContext;
  vi.restoreAllMocks();
});
function directInstance() {
  const instance = createAgentTools({ register: false, adapter: staticAdapter([]) });
  w.AgentProse = { instance, ready: instance.ready.then(() => instance) };
  return instance;
}
describe('discovery fallback regressions', () => {
  it.each(['document', 'ToolSource'])('keeps unregistered tools callable with %s discovery and follows later native changes', async (kind) => {
    const inst = directInstance();
    const api = new EventTarget() as any;
    const native = { name: 'native', execute: vi.fn(async () => 'native result') };
    let tools: any[] = [];
    if (kind === 'document') {
      d.modelContext = Object.assign(api, { registerTool() {}, getTools: async () => tools, executeTool: vi.fn() });
    } else {
      w.toolManager = { registerTool() {} };
      w.ToolSource = class { constructor() { return Object.assign(api, { tools }); } };
    }
    const update = observe();
    await flush();
    const direct = update.mock.calls.at(-1)![0];
    expect(direct.tools).toBe(inst.tools);
    expect(await direct.run(inst.tools.find((t) => t.name === 'list_posts'), {})).toMatchObject({ items: [] });
    tools = [native]; api.tools = tools;
    api.dispatchEvent(new Event(kind === 'document' ? 'toolchange' : 'change'));
    await flush();
    expect(update.mock.calls.at(-1)![0].tools).toEqual([native]);
  });
  it('does not let an older failed discovery overwrite native tools after readiness', async () => {
    let ready!: () => void;
    w.AgentProse = { instance: { tools: [{ name: 'local' }] }, ready: new Promise<void>((r) => { ready = r; }) };
    const api = new EventTarget() as any;
    const native = { name: 'native' };
    d.modelContext = Object.assign(api, { registerTool() {}, executeTool() {}, getTools: vi.fn().mockRejectedValueOnce(new Error('not ready')).mockResolvedValue([native]) });
    const update = observe();
    await flush();
    api.dispatchEvent(new Event('toolchange'));
    await flush();
    expect(update.mock.calls.at(-1)![0].tools).toEqual([native]);
    ready(); await flush();
    expect(update.mock.calls.at(-1)![0].tools).toEqual([native]);
    expect(update).toHaveBeenCalledOnce();
  });
});
