export function PlansPlaceholder() {
  return <div aria-busy="true" className="grid gap-4 lg:grid-cols-3">
    {["free", "pro", "ultra"].map(plan =>
      <div key={plan} className="min-h-80 rounded-3xl border border-white/10 bg-white/[0.03]" />
    )}
  </div>;
}
