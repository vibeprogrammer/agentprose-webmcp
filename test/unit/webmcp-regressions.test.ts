import { afterEach, describe, expect, it, vi } from 'vitest';
import { register } from '../../src/core/register';
import type { ToolDefinition } from '../../src/core/types';

const tool: ToolDefinition = { name: 'regression', description: 'Compatibility regression', execute: () => ({ ok: true }) };
const win = window as any;
const doc = document as any;
const nav = navigator as any;
afterEach(() => {
  delete win.toolManager;
  delete doc.modelContext;
  delete nav.modelContext;
});

describe('real generation registration contracts', () => {
  it('puts experimental v2 registration ownership and visibility on the one dictionary', async () => {
    const registerTool = vi.fn();
    win.toolManager = { registerTool };
    const registration = await register([tool], {
      exposedTo: ['https://caller.example'],
      composedUnderAncestorOrigins: ['https://embedder.example'],
    });
    expect(registerTool).toHaveBeenCalledOnce();
    const [definition] = registerTool.mock.calls[0];
    expect(definition.exposedToOrigins).toEqual(['https://caller.example']);
    expect(definition.composedUnderAncestorOrigins).toEqual(['https://embedder.example']);
    expect(definition.signal.aborted).toBe(false);
    // Published CG draft takes a second options dictionary; Chromium main's
    // gated WebMCPv2 currently reads those members from the first dictionary.
    expect(registerTool.mock.calls[0][1].signal).toBe(definition.signal);
    registration.unregister();
    expect(definition.signal.aborted).toBe(true);
  });

  it('passes registration AbortSignal to historical navigator implementations too', async () => {
    const registerTool = vi.fn();
    nav.modelContext = { registerTool };
    const registration = await register([tool], {});
    const signal = registerTool.mock.calls[0][1]?.signal;
    expect(signal).toBeInstanceOf(AbortSignal);
    registration.unregister();
    expect(signal.aborted).toBe(true);
  });

  it('removes a pre-AbortSignal registration using its supported unregisterTool method', async () => {
    const unregisterTool = vi.fn();
    nav.modelContext = { registerTool: vi.fn(), unregisterTool };
    const registration = await register([tool], {});
    registration.unregister();
    registration.unregister();
    expect(unregisterTool).toHaveBeenCalledOnce();
    expect(unregisterTool).toHaveBeenCalledWith('regression');
  });
});
