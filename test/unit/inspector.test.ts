import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ToolView } from '../../src/core/tool-source';
const observation = vi.hoisted(() => ({ update: undefined as ((v: ToolView) => void) | undefined, signal: undefined as AbortSignal | undefined }));
vi.mock('../../src/core/tool-source', async (original) => ({
  ...await original<typeof import('../../src/core/tool-source')>(),
  observeTools: (update: (v: ToolView) => void, signal: AbortSignal) => Object.assign(observation, { update, signal }),
}));
async function mount() {
  const mod = await import('../../src/inspector');
  await mod.mount(true);
  return document.getElementById('agentprose-inspector')!.shadowRoot!;
}
const tool = { name: 'search', description: 'Search', inputSchema: { type: 'object', properties: { query: { type: 'string' } } } };
afterEach(async () => {
  document.getElementById('agentprose-inspector')?.remove();
  await Promise.resolve();
  vi.restoreAllMocks();
});
describe('inspector discovery lifecycle regressions', () => {
  it('keeps observation alive across persisted pagehide and tears down on real unload', async () => {
    await mount();
    const signal = observation.signal!;
    const cached = new Event('pagehide');
    Object.defineProperty(cached, 'persisted', { value: true }); // happy-dom omits PageTransitionEventInit.persisted
    window.dispatchEvent(cached);
    expect(signal.aborted).toBe(false);
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    observation.update!({ mode: 'restored', tools: [tool], run: vi.fn() });
    expect(document.getElementById('agentprose-inspector')!.shadowRoot!.textContent).toContain('search');
    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false }));
    expect(signal.aborted).toBe(true);
  });
  it('preserves unchanged rows, typed arguments, results and pending calls on discovery updates', async () => {
    const root = await mount();
    let finish!: (v: any) => void;
    const run = vi.fn(() => new Promise((r) => { finish = r; }));
    const view = { mode: 'test', tools: [tool], run };
    observation.update!(view);
    const row = root.querySelector('details')!;
    row.open = true;
    const input = row.querySelector('input')!;
    input.value = 'typed query';
    row.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(run).toHaveBeenCalled();
    observation.update!({ ...view, tools: [tool, { name: 'unrelated' }] });
    expect(root.querySelector('details')).toBe(row);
    expect(row.open).toBe(true);
    expect(row.querySelector('input')!.value).toBe('typed query');
    finish({ answer: 'kept' });
    await Promise.resolve(); await Promise.resolve();
    expect(root.querySelector('details .out')!.textContent).toContain('kept');
    observation.update!(view);
    expect(root.querySelectorAll('details')).toHaveLength(1);
    expect(root.querySelector('details')).toBe(row);
    expect(root.querySelector('details .out')!.textContent).toContain('kept');
  });
});
