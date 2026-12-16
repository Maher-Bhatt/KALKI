/** The service can return HTTP 200 with a domain failure, including a missing task. */
export function confirmed(result: {ok:boolean;data?:unknown}): boolean {
  return result.ok && !!result.data && typeof result.data === 'object'
    && 'ok' in result.data && result.data.ok === true
}

/** Prevent a slow search or an older range query from overwriting the next one. */
export function requestSequence() {
  let version = 0
  return {
    begin() { const ticket = ++version; return () => ticket === version },
    cancel() { version++ },
  }
}

/** Transport errors should not clear the user's draft or strand a busy button. */
export async function attempt<T>(request: Promise<{ok:boolean;status:number;data:T}>) {
  try { return await request }
  catch { return {ok:false, status:0, data:undefined} }
}
