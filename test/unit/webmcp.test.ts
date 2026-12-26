import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAgentTools } from '../../src/index';
import { instrument, loadPolyfill, register } from '../../src/core/register';
import { annotations, descriptor, selectApi } from '../../src/core/webmcp';
import { nativeRun } from '../../src/core/native-run';
import { observeTools, inputSchema, type ToolView } from '../../src/core/tool-source';
import type { ToolDefinition } from '../../src/core/types';

const tool: ToolDefinition = { name: 'test', title: 'Test', description: 'Test tool', execute: () => ({ ok: true }) };
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const win = window as any;
const doc = document as any;
const nav = navigator as any;
afterEach(() => {
  delete win.toolManager;
  delete win.ToolSource;
  delete win.AgentProse;
  delete doc.modelContext;
  delete nav.modelContext;
  vi.restoreAllMocks();
});

describe('WebMCP generation adapters', () => {
  it('prefers Manager exactly once when all APIs coexist; nests required metadata', async () => {
    const newest = vi.fn();
    const older = vi.fn();
    win.toolManager = { registerTool: newest };
    doc.modelContext = { registerTool: older };
    nav.modelContext = { registerTool: older };
    const execute = vi.fn(() => '123');
    const r = await register([{ ...tool, execute, annotations: { readOnlyHint: true, untrustedContentHint: true, audienceHint: 'user' } }], {});
    expect(r.mode).toBe('native'); // public mode contract unchanged
    expect(newest).toHaveBeenCalledTimes(1);
    expect(older).not.toHaveBeenCalled();
    const [def, options] = newest.mock.calls[0];
    expect(def).toEqual({
      name: 'test', execute, signal: options.signal,
      naturalLanguageProperties: {
        title: 'Test', description: 'Test tool', inputSchema: { type: 'object', properties: {} }, outputSchema: {},
        annotations: { effectHint: 'none', outputTrustHint: 'untrusted', audienceHint: 'user' },
      },
    });
    expect(await def.execute({})).toBe('123');
    expect(options.signal.aborted).toBe(false);
    r.unregister();
    expect(options.signal.aborted).toBe(true);
  });
  it.each(['tool-manager', 'document'] as const)('translates schemas/origins for %s, without conflating composition', async (kind) => {
    const registerTool = vi.fn();
    if (kind === 'tool-manager') win.toolManager = { registerTool };
    else doc.modelContext = { registerTool };
    const outputSchema = { type: 'string' };
    await register([{ ...tool, outputSchema }], {
      exposedTo: ['https://old.example'], exposedToOrigins: ['https://new.example'],
      composedUnderAncestorOrigins: ['https://embedder.example'],
    });
    const [def, options] = registerTool.mock.calls[0];
    expect(kind === 'tool-manager' ? def.naturalLanguageProperties.outputSchema : def.outputSchema).toBe(outputSchema);
    expect(options).toMatchObject(kind === 'tool-manager'
      ? { exposedToOrigins: ['https://new.example'], composedUnderAncestorOrigins: ['https://embedder.example'] }
      : { exposedTo: ['https://new.example'] });
    expect(options[kind === 'tool-manager' ? 'exposedTo' : 'exposedToOrigins']).toBeUndefined();
    if (kind === 'document') expect(options.composedUnderAncestorOrigins).toBeUndefined();
  });
  it('translates the old origin alias to Manager, but defaults to same-origin', async () => {
    const registerTool = vi.fn();
    win.toolManager = { registerTool };
    await register([tool], { exposedTo: ['https://partner.example'] });
    expect(registerTool.mock.calls[0][1].exposedToOrigins).toEqual(['https://partner.example']);
    await register([tool], {});
    expect(Object.keys(registerTool.mock.calls[1][1])).toEqual(['signal']);
  });
  it('uses document before navigator and skips incomplete roots', async () => {
    win.toolManager = { registerTool: true };
    doc.modelContext = { registerTool: vi.fn() };
    nav.modelContext = { registerTool: vi.fn() };
    expect(selectApi().kind).toBe('document');
    await register([tool], {});
    expect(doc.modelContext.registerTool).toHaveBeenCalledOnce();
    expect(nav.modelContext.registerTool).not.toHaveBeenCalled();
    doc.modelContext = {};
    expect(selectApi().kind).toBe('navigator');
    expect(selectApi(false).kind).toBe('none');
  });
  it('does not load an old polyfill over newest native registration', async () => {
    const append = vi.spyOn(document.head, 'appendChild');
    win.toolManager = { registerTool: vi.fn() };
    expect(await loadPolyfill('/unused.js')).toBe(true);
    await createAgentTools({ polyfill: true }).ready;
    expect(append).not.toHaveBeenCalled();
  });
  it('register:false never registers, signals readiness or loads a polyfill; direct calls work', async () => {
    win.toolManager = { registerTool: vi.fn(), waitForToolsUntil: vi.fn() };
    const i = createAgentTools({ register: false, polyfill: true, tools: [tool] });
    expect((await i.ready).mode).toBe('none');
    expect(await i.call('test')).toEqual({ ok: true });
    expect(win.toolManager.registerTool).not.toHaveBeenCalled();
    expect(win.toolManager.waitForToolsUntil).not.toHaveBeenCalled();
  });
  it.each(['tool-manager', 'document'] as const)('signals the pending initialization promise on %s and cleans up destroy-before-ready', async (kind) => {
    let finish!: () => void;
    const pending = new Promise<void>((r) => { finish = r; });
    const signals: AbortSignal[] = [];
    const api = {
      registerTool: vi.fn((_t, o) => { signals.push(o.signal); return pending; }),
      waitForToolsUntil: vi.fn(),
    };
    if (kind === 'tool-manager') win.toolManager = api;
    else doc.modelContext = api;
    const i = createAgentTools();
    expect(api.waitForToolsUntil).toHaveBeenCalledWith(i.ready);
    i.destroy();
    finish();
    await i.ready;
    await tick();
    expect(signals.every((s) => s.aborted)).toBe(true);
  });
  it('tolerates readiness-method rejection without changing selection', async () => {
    win.toolManager = { registerTool: vi.fn(), waitForToolsUntil() { throw new DOMException('too late', 'InvalidStateError'); } };
    expect((await createAgentTools().ready).failed).toEqual([]);
  });
  it.each(['SecurityError', 'InvalidStateError', 'TypeError', 'DataError'])('isolates %s without downgrade or duplicate execution', async (name) => {
    win.toolManager = { registerTool: vi.fn((t) => {
      if (t.name === 'bad') throw new DOMException('rejected', name);
    }) };
    doc.modelContext = { registerTool: vi.fn() };
    const r = await register([tool, { ...tool, name: 'bad' }], {});
    expect(r.registered).toEqual(['test']);
    expect(r.failed).toEqual([{ name: 'bad', error: name + ': rejected' }]);
    expect(doc.modelContext.registerTool).not.toHaveBeenCalled();
  });
  it('keeps registration abort separate from an in-flight execution signal', async () => {
    let def: any, options: any;
    win.toolManager = { registerTool(t: any, o: any) { def = t; options = o; } };
    const invocation = new AbortController();
    const execute = vi.fn(async (_i, opts) => opts.signal.aborted);
    const r = await register([{ ...tool, execute }], {});
    r.unregister();
    expect(options.signal.aborted).toBe(true);
    expect(await def.execute({}, { signal: invocation.signal })).toBe(false);
    invocation.abort();
    expect(await def.execute({}, { signal: invocation.signal })).toBe(true);
  });
});

describe('annotation semantics', () => {
  it('does not equate false/absent old hints with trusted or modifies', () => {
    expect(annotations({ readOnlyHint: false, untrustedContentHint: false })).toEqual({ effectHint: 'unknown', outputTrustHint: 'unknown', audienceHint: 'unknown' });
    expect(annotations({ consequentialHint: true, readOnlyHint: true, debugging: true }).effectHint).toBe('consequential');
    expect(annotations({ debugging: true }).audienceHint).toBe('developer');
  });
  it('gives explicit enums precedence and maps them back for older APIs', () => {
    const a = { effectHint: 'modifies' as const, readOnlyHint: true, outputTrustHint: 'unknown' as const, untrustedContentHint: true, audienceHint: 'user' as const, debugging: true };
    expect(annotations(a)).toEqual({ effectHint: 'modifies', outputTrustHint: 'unknown', audienceHint: 'user' });
    expect((descriptor({ ...tool, annotations: a }, 'document') as any).annotations).toEqual({ readOnlyHint: false, consequentialHint: false, untrustedContentHint: false, debugging: false });
  });
});

describe('execution contracts', () => {
  it.each(['123', '{"answer":42}', 'plain text', null, { ok: true }])('does not decode/replay a new Tool.execute result %j', async (value) => {
    const execute = vi.fn(async () => value);
    const signal = new AbortController().signal;
    expect(await nativeRun(undefined, { execute }, { x: 1 }, { signal })).toEqual(value);
    expect(execute).toHaveBeenCalledOnce();
    expect(execute).toHaveBeenCalledWith({ x: 1 }, { signal });
  });
  it('decodes only old JSON-text results, accepting old object/plain-string results', async () => {
    for (const [wire, value] of [['{"ok":true}', { ok: true }], [{ ok: true }, { ok: true }], ['plain text', 'plain text']]) {
      expect(await nativeRun({ executeTool: async () => wire }, {}, {})).toEqual(value);
    }
  });
  it('never repeats a new or old tool after arbitrary TypeError/ToolExecutionError/platform errors', async () => {
    for (const error of [new TypeError('side effect already happened'), Object.assign(new Error('tool failed'), { name: 'ToolExecutionError', cause: { reason: 'bad' } }), new DOMException('gone', 'InvalidStateError')]) {
      const execute = vi.fn(async () => { throw error; });
      await expect(nativeRun(undefined, { execute }, {})).rejects.toBe(error);
      expect(execute).toHaveBeenCalledOnce();
      const executeTool = vi.fn(execute);
      await expect(nativeRun({ executeTool }, {}, {})).rejects.toBe(error);
      expect(executeTool).toHaveBeenCalledOnce();
    }
  });
  it.each(['tool-manager', 'document', 'navigator', 'none'] as const)('preserves exactly-once instrumentation and envelopes on %s', async (kind) => {
    let def: any;
    const api = { registerTool(t: any) { def = t; } };
    if (kind === 'tool-manager') win.toolManager = api;
    if (kind === 'document') doc.modelContext = api;
    if (kind === 'navigator') nav.modelContext = api;
    const hook = vi.fn(), event = vi.fn(), beacon = vi.fn(() => true);
    vi.spyOn(navigator, 'sendBeacon').mockImplementation(beacon);
    document.addEventListener('agentprose:call', event, { once: true });
    const t = instrument({ ...tool, execute: () => { throw new TypeError('oops'); } }, { onToolCall: hook, analytics: '/collect' });
    await register([t], {});
    expect(await (def || t).execute({})).toEqual({ error: 'tool_failed', message: 'oops' });
    expect(hook).toHaveBeenCalledOnce();
    expect(event).toHaveBeenCalledOnce();
    expect(beacon).toHaveBeenCalledOnce();
    expect(JSON.parse(beacon.mock.calls[0][1] as string)).toMatchObject({ tool: 'test', ok: false, err: 'oops' });
  });
});

describe('discovery adapters', () => {
  it('reads object/string/null historical schemas without copying opaque Tool identities', () => {
    const schema = { type: 'object', properties: { query: { type: 'string' } } };
    expect(inputSchema({ name: 'object', inputSchema: schema })).toBe(schema);
    expect(inputSchema(Object.create({ name: 'string', inputSchema: JSON.stringify(schema) }))).toEqual(schema);
    for (const value of [null, undefined, '{malformed', '"string"', '3']) {
      expect(inputSchema({ name: 'empty', inputSchema: value })).toEqual({});
    }
  });
  it('observes initially-empty ToolSource, replacements/removals, nonenumerable getters and abort', () => {
    win.toolManager = { registerTool() {} };
    let source: any, options: any;
    win.ToolSource = class extends EventTarget {
      tools: any[] = [];
      constructor(target: Window, o: any) { super(); expect(target).toBe(window); source = this; options = o; }
    };
    const ac = new AbortController();
    const views: ToolView[] = [];
    observeTools((v) => views.push(v), ac.signal);
    expect(views[0].tools).toEqual([]);
    expect(options).toEqual({ signal: ac.signal }); // no cross-origin grants
    const t = Object.create({ get name() { return 'native'; }, inputSchema: null, annotations: null, execute: vi.fn() });
    source.tools = [t];
    source.dispatchEvent(new Event('change'));
    expect(views[1].tools[0]).toBe(t);
    expect(views[1].tools[0].name).toBe('native');
    expect(JSON.stringify(t)).toBe('{}');
    const replacement = Object.create(t);
    source.tools = [replacement];
    source.dispatchEvent(new Event('change'));
    expect(views[2].tools[0]).toBe(replacement);
    source.tools = [];
    source.dispatchEvent(new Event('change'));
    expect(views[3].tools).toEqual([]);
    ac.abort();
    source.dispatchEvent(new Event('change'));
    expect(views).toHaveLength(4);
  });
  it.each(['document', 'navigator'] as const)('discovers and invokes %s tools without cloning identities', async (kind) => {
    const t = Object.create({ name: 'old' });
    const api = { registerTool() {}, getTools: async () => [t], executeTool: vi.fn(async () => '{"ok":true}') };
    if (kind === 'document') doc.modelContext = api;
    else nav.modelContext = api;
    const update = vi.fn();
    const ac = new AbortController();
    observeTools(update, ac.signal);
    await tick();
    const view = update.mock.calls[0][0];
    expect(view.tools[0]).toBe(t);
    expect(await view.run(t, {})).toEqual({ ok: true });
    expect(api.executeTool.mock.calls[0][0]).toBe(t);
    ac.abort();
  });
  it.each([false, true])('uses direct registry with absent discovery (Manager=%s), not a second registration', async (manager) => {
    if (manager) win.toolManager = { registerTool: vi.fn() };
    const call = vi.fn(async () => '123');
    win.AgentProse = { ready: Promise.resolve(), instance: { tools: [tool], call } };
    const update = vi.fn();
    const ac = new AbortController();
    observeTools(update, ac.signal);
    await tick();
    expect(await update.mock.calls[0][0].run(tool, {})).toBe('123');
    expect(call).toHaveBeenCalledWith('test', {});
    if (manager) expect(win.toolManager.registerTool).not.toHaveBeenCalled();
    ac.abort();
  });
});
