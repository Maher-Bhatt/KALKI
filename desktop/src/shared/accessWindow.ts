/** Billing timestamps are UTC milliseconds. An expired cached profile cannot grant Ultra. */
export function accessWindow(plan: unknown, until: number | undefined, now: number) {
  if (plan !== 'ultra' && plan !== 'pro') return 'free'
  return typeof until === 'number' && Number.isFinite(until) && now < until ? plan : 'free'
}
