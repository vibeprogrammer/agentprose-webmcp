import type { Config, ToolDefinition } from './types';

export type ApiKind = 'tool-manager' | 'document' | 'navigator' | 'none';

/** Capability selection, not UA sniffing. Never retry a failed registration on another root. */
export function selectApi(legacy = true): { api: any; kind: ApiKind } {
  const w: any = typeof window === 'undefined' ? undefined : window;
  const d: any = typeof document === 'undefined' ? undefined : document;
  const n: any = typeof navigator === 'undefined' ? undefined : navigator;
  if (typeof w?.toolManager?.registerTool === 'function') return { api: w.toolManager, kind: 'tool-manager' };
  if (typeof d?.modelContext?.registerTool === 'function') return { api: d.modelContext, kind: 'document' };
  if (legacy && typeof n?.modelContext?.registerTool === 'function') return { api: n.modelContext, kind: 'navigator' };
  return { api: undefined, kind: 'none' };
}

/** Explicit enum hints win over historical booleans; a false boolean never asserts trust/effects. */
export function annotations(a: ToolDefinition['annotations'] = {}) {
  return {
    effectHint: a.effectHint ?? (a.consequentialHint ? 'consequential' : a.readOnlyHint ? 'none' : 'unknown'),
    outputTrustHint: a.outputTrustHint ?? (a.untrustedContentHint ? 'untrusted' : 'unknown'),
    audienceHint: a.audienceHint ?? (a.debugging ? 'developer' : 'unknown'),
  };
}

/** The public ToolDefinition is canonical; only this boundary serializes a generation's dictionary. */
export function descriptor(t: ToolDefinition, kind: ApiKind) {
  const meta = {
    title: t.title,
    description: t.description,
    inputSchema: t.inputSchema ?? { type: 'object', properties: {} },
    outputSchema: t.outputSchema ?? {},
    annotations: kind === 'tool-manager' ? annotations(t.annotations) : legacyAnnotations(t.annotations),
  };
  return kind === 'tool-manager' ? { name: t.name, execute: t.execute, naturalLanguageProperties: meta } : { name: t.name, execute: t.execute, ...meta };
}

function legacyAnnotations(a: ToolDefinition['annotations']) {
  if (!a) return undefined;
  return {
    readOnlyHint: a.effectHint ? a.effectHint === 'none' : a.readOnlyHint,
    consequentialHint: a.effectHint ? a.effectHint === 'consequential' : a.consequentialHint,
    untrustedContentHint: a.outputTrustHint ? a.outputTrustHint === 'untrusted' : a.untrustedContentHint,
    debugging: a.audienceHint ? a.audienceHint === 'developer' : a.debugging,
  };
}

export function registrationOptions(cfg: Config, kind: ApiKind, signal: AbortSignal) {
  const origins = cfg.exposedToOrigins ?? cfg.exposedTo;
  return {
    signal,
    ...(origins?.length ? { [kind === 'tool-manager' ? 'exposedToOrigins' : 'exposedTo']: origins } : {}),
    ...(kind === 'tool-manager' && cfg.composedUnderAncestorOrigins?.length ? { composedUnderAncestorOrigins: cfg.composedUnderAncestorOrigins } : {}),
  };
}

/** Readiness is additive; an absent/too-late preview method must not break registration. */
export function signalReady(promise: Promise<unknown>, legacy = true) {
  try {
    selectApi(legacy).api?.waitForToolsUntil?.(promise);
  } catch {
    /* unsupported timing or preview implementation */
  }
}
