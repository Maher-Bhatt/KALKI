import { useEffect, useState } from 'react'
import { PLAN_LABEL } from '../../../shared/entitlement'
import { PET_SKINS, petLimit, petsForPlan, rosterOf, skinAllowed, skinOf, type PetProfile } from '../../../shared/pets'
import { Bolt } from '../pet/Bolt'

interface Props {
  plan: string
  pets: PetProfile[] | undefined
  activePet: string | undefined
  petName: string | undefined
  /** Saves through kalki:prefs:set; the main process applies the plan's limits. */
  save: (patch: { pets?: PetProfile[]; activePet?: string }, message: string) => Promise<void>
  flash: (message: string) => void
}

const newId = (taken: Set<string>): string => {
  for (let i = 2; i < 100; i++) if (!taken.has(`pet-${i}`)) return `pet-${i}`
  return `pet-${Date.now().toString(36)}`
}
const SUGGESTED = ['Pixel', 'Nova', 'Echo', 'Sprocket', 'Juno']

/** Settings > Companion: the pets you keep, which one is out, their names and looks. */
export function PetRoster({ plan, pets, activePet, petName, save, flash }: Props) {
  const all = rosterOf(pets, petName)
  const { pets: shown, active } = petsForPlan(all, activePet ?? '', plan)
  const away = all.length - shown.length
  const limit = petLimit(plan)
  const [names, setNames] = useState<Record<string, string>>({})
  useEffect(() => setNames({}), [pets])

  // A look the plan no longer includes shows as Classic; write the stored look back so it isn't lost.
  const stored = new Map(all.map((p) => [p.id, p]))
  const write = (list: PetProfile[], message: string, nextActive?: string) => {
    const keep = list.map((p) => {
      const old = stored.get(p.id)
      return old && p.skin === 'classic' && !skinAllowed(old.skin, plan) ? { ...p, skin: old.skin } : p
    })
    return save({ pets: keep.concat(all.slice(shown.length)), ...(nextActive ? { activePet: nextActive } : {}) }, message)
  }

  const add = () => {
    if (shown.length >= limit) {
      flash(limit < 3 ? 'More pets come with Pro (3) and Ultra (6). See Plan to upgrade.' : limit < 6 ? 'Ultra keeps up to 6 pets. See Plan to upgrade.' : 'You have the most pets KALKI keeps.')
      return
    }
    const id = newId(new Set(all.map((p) => p.id)))
    const name = SUGGESTED.find((n) => !all.some((p) => p.name === n)) ?? 'Bolt'
    void write([...shown, { id, name, skin: 'classic' }], `${name} joined`)
  }

  return (
    <div className="mb-4 space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <div className="text-[13px] font-medium text-text">Your pets</div>
          <p className="text-[11.5px] text-mut">One is out on your desktop at a time. Free keeps 1, Pro 3, Ultra 6.</p>
        </div>
        <span className="font-mono text-[11px] tabular-nums text-t2">{shown.length} / {limit}</span>
      </div>
      <ul className="grid gap-2 sm:grid-cols-2" aria-label="Your pets">
        {shown.map((p) => {
          const isActive = p.id === active.id
          const draft = names[p.id] ?? p.name
          return (
            <li key={p.id} className={`rounded-xl border p-3 transition-colors ${isActive ? 'border-fil/60 bg-fil/[0.06]' : 'border-line bg-inset'}`}>
              <div className="flex items-center gap-3">
                <Bolt pose={isActive ? 'wave' : 'idle'} size={56} headOnly paused={!isActive} skin={p.skin} />
                <div className="min-w-0 flex-1">
                  <input
                    aria-label={`Name of ${p.name}`}
                    value={draft}
                    maxLength={24}
                    onChange={(e) => setNames((n) => ({ ...n, [p.id]: e.target.value }))}
                    onBlur={() => {
                      const v = draft.trim()
                      if (!v || v === p.name) { setNames((n) => ({ ...n, [p.id]: p.name })); return }
                      void write(shown.map((x) => (x.id === p.id ? { ...x, name: v } : x)), 'Name saved')
                    }}
                    onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
                    className="w-full rounded-md border border-transparent bg-transparent px-1 py-0.5 text-[13px] font-medium text-text hover:border-line focus:border-fil/60 focus:outline-none"
                  />
                  <div className="mt-1 flex items-center gap-2">
                    {isActive
                      ? <span className="rounded bg-fil/15 px-1.5 py-0.5 text-[10.5px] text-accent">On your desktop</span>
                      : (
                        <button type="button" className="kl-btn-press rounded-md border border-line px-2 py-0.5 text-[11px] text-t2 hover:border-lst hover:text-text"
                          onClick={() => void write(shown, `${p.name} is out`, p.id)}>
                          Send out
                        </button>
                      )}
                    {shown.length > 1 && (
                      <button type="button" className="rounded-md px-1.5 py-0.5 text-[11px] text-mut hover:text-text"
                        aria-label={`Remove ${p.name}`}
                        onClick={() => void write(shown.filter((x) => x.id !== p.id), `${p.name} removed`)}>
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-1.5" role="radiogroup" aria-label={`Look for ${p.name}`}>
                {PET_SKINS.map((s) => {
                  const allowed = skinAllowed(s.id, plan)
                  const on = skinOf(p.skin).id === s.id
                  const tier = s.plan === 'free' ? '' : PLAN_LABEL[s.plan]
                  return (
                    <button
                      key={s.id}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      aria-label={allowed ? s.name : `${s.name}, included with ${tier}`}
                      title={allowed ? s.name : `${s.name}: included with ${tier}`}
                      onClick={() => {
                        if (!allowed) { flash(`The ${s.name} look is included with ${tier}. See Plan to upgrade.`); return }
                        if (!on) void write(shown.map((x) => (x.id === p.id ? { ...x, skin: s.id } : x)), `${p.name}: ${s.name}`)
                      }}
                      className={`relative size-6 rounded-full ring-offset-2 ring-offset-[var(--color-inset,transparent)] transition ${on ? 'ring-2 ring-fil' : 'ring-1 ring-white/15 hover:ring-white/40'} ${allowed ? '' : 'opacity-45'}`}
                      style={{ background: `linear-gradient(135deg, ${s.shell} 0 55%, ${s.accent} 55% 100%)` }}
                    />
                  )
                })}
              </div>
            </li>
          )
        })}
      </ul>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={add}
          className={`kl-btn-press rounded-lg border border-dashed px-3 py-1.5 text-[12px] ${shown.length < limit ? 'border-lst text-text hover:bg-white/[0.03]' : 'border-line text-mut'}`}>
          + Add a pet
        </button>
        {shown.length >= limit && limit < 6 && (
          <span className="text-[11.5px] text-mut">{limit < 3 ? `More pets come with ${PLAN_LABEL.pro} and ${PLAN_LABEL.ultra}.` : `${PLAN_LABEL.ultra} keeps up to 6.`}</span>
        )}
        {away > 0 && <span className="text-[11.5px] text-mut">{away} more {away === 1 ? 'pet is' : 'pets are'} put away and will come back with a bigger plan.</span>}
      </div>
    </div>
  )
}
