/**
 * New Tool.execute returns a JSON value (including legitimate strings), untouched.
 * Only historical executeTool returns JSON text. Retry only an explicit pre-execution
 * input-parser rejection, never an arbitrary tool TypeError (which could follow a side effect).
 */
export async function nativeRun(mc: any, t: any, input: any, opts?: { signal?: AbortSignal }): Promise<any> {
  if (typeof t?.execute === 'function') return t.execute(input, opts);
  let r: any;
  try {
    r = await mc.executeTool(t, input, opts);
  } catch (e) {
    if (!(e instanceof TypeError) || !e.message.startsWith('Failed to parse input')) throw e;
    r = await mc.executeTool(t, JSON.stringify(input ?? {}), opts);
  }
  if (typeof r !== 'string') return r;
  try {
    return JSON.parse(r);
  } catch {
    return r;
  }
}
