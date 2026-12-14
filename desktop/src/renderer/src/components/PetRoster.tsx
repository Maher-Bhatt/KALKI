import { useEffect, useState } from 'react'
import { ExternalLink } from 'lucide-react'
import { PLAN_LABEL } from '../../../shared/entitlement'
import {
  ALL_HOODIE_COLORS,
  HOODIE_COLORS,
  MARKETPLACE_PET_SPECIES,
  PET_SPECIES,
  hoodieAllowed,
  outfitOf,
  petLimit,
  petsForPlan,
  rosterOf,
  speciesAllowed,
  speciesOf,
  type PetOutfit,
  type PetProfile,
} from '../../../shared/pets'
import { kalki } from '../lib/bridge'
import { Bolt } from '../pet/Bolt'

interface Props {
  plan: string
  ownedMarketplaceIds?: string[]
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
const SUGGESTED: Record<string, string[]> = {
  bolt: ['Bolt', 'Sprocket', 'Pixel'], cat: ['Mochi', 'Luna', 'Biscuit'], dog: ['Buddy', 'Coco', 'Max'],
  fox: ['Ember', 'Rusty', 'Kit'], bunny: ['Clover', 'Snow', 'Pip'], panda: ['Bao', 'Momo', 'Dumpling'],
  kibo: ['Kibo', 'Sprout', 'Leafy'], nova: ['Nova', 'Orbit', 'Astra'], kuro: ['Kuro', 'Ronin', 'Kage'], draco: ['Draco', 'Ember', 'Jade'],
  pika: ['Voltchu', 'Sparky', 'Zap'], ignis: ['Ignis', 'Blaze', 'Cinder'], squirt: ['Tide', 'Splash', 'Ripple'],
  gloom: ['Gloom', 'Hex', 'Umbra'], aura: ['Aura', 'Riolu', 'Pulse'], psy: ['Psi', 'Nova', 'Cosmo'],
  stark: ['Jarvis', 'Friday', 'Mark'], spidey: ['Spidey', 'Miles', 'Silk'], panther: ['Shuri', 'Okoye', 'Vibran'],
  mystic: ['Strange', 'Wong', 'Agamotto'], thor: ['Mjolnir', 'Storm', 'Valkyrie'], hulk: ['Gamma', 'Banner', 'Smash'],
  merc: ['Wade', 'Katana', 'Chimmy'], knight: ['Vessel', 'Hornet', 'Shade'], vox: ['Voxel', 'Creeper', 'Block'],
  eva: ['Unit-01', 'Rei', 'Asuka'], valor: ['Jett', 'Omen', 'Raze'], slime: ['Slimey', 'Rimuru', 'Gel'],
}

/** Settings > Companion: the pets you keep, which one is out, their names and looks. */
export function PetRoster({ plan, ownedMarketplaceIds = [], pets, activePet, petName, save, flash }: Props) {
  const all = rosterOf(pets, petName)
  const { pets: shown, active } = petsForPlan(all, activePet ?? '', plan, ownedMarketplaceIds)
  const away = all.length - shown.length
  const limit = petLimit(plan, ownedMarketplaceIds)
  const ownedSpecies = MARKETPLACE_PET_SPECIES.filter((sp) => sp.skuId && ownedMarketplaceIds.includes(sp.skuId))
  const speciesChoices = [...PET_SPECIES, ...ownedSpecies]
  const [names, setNames] = useState<Record<string, string>>({})
  useEffect(() => setNames({}), [pets])

  // An animal the plan no longer includes shows as Bolt; write the stored one back so it isn't lost.
  const stored = new Map(all.map((p) => [p.id, p]))
  const write = (list: PetProfile[], message: string, nextActive?: string) => {
    const keep = list.map((p) => {
      const old = stored.get(p.id)
      return old && p.species === 'bolt' && !speciesAllowed(old.species, plan, ownedMarketplaceIds) ? { ...p, species: old.species } : p
    })
    return save({ pets: keep.concat(all.slice(shown.length)), ...(nextActive ? { activePet: nextActive } : {}) }, message)
  }

  const add = () => {
    if (shown.length >= limit) {
      flash(limit < 3 ? 'More pets come with Pro (3), Ultra (6), or Marketplace Drops.' : limit < 6 ? 'Ultra keeps up to 6 pets plus Marketplace collectibles.' : 'You reached your active roster capacity.')
      return
    }
    const id = newId(new Set(all.map((p) => p.id)))
    // Start with an animal allowed for your account that you don't have yet.
    const species = speciesChoices.find((s) => speciesAllowed(s.id, plan, ownedMarketplaceIds) && !shown.some((p) => p.species === s.id))?.id ?? 'bolt'
    const name = SUGGESTED[species]?.find((n) => !all.some((p) => p.name === n)) ?? speciesOf(species).name
    void write([...shown, { id, name, species }], `${name} joined`)
  }

  return (
    <div className="mb-4 space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <div className="text-[13px] font-medium text-text">Your pets</div>
          <p className="text-[11.5px] text-mut">One is out on your desktop at a time. Free: Bolt. Pro: 3 pets, adds the cat and dog. Ultra: 6 pets, adds the fox, bunny and panda.</p>
        </div>
        <span className="shrink-0 whitespace-nowrap font-mono text-[11px] tabular-nums text-t2">{shown.length} / {limit}</span>
      </div>
      <ul className="grid gap-2 sm:grid-cols-2" aria-label="Your pets">
        {shown.map((p) => {
          const isActive = p.id === active.id
          const draft = names[p.id] ?? p.name
          return (
            <li key={p.id} className={`rounded-xl border p-3 transition-colors ${isActive ? 'border-fil/60 bg-fil/[0.06]' : 'border-line bg-inset'}`}>
              <div className="flex items-center gap-3">
                <Bolt pose={isActive ? 'wave' : 'idle'} size={76} paused={!isActive} species={p.species} outfit={p.outfit} />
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
              <div className="mt-3 grid grid-cols-6 gap-1.5" role="radiogroup" aria-label={`Animal for ${p.name}`}>
                {speciesChoices.map((sp) => {
                  const allowed = speciesAllowed(sp.id, plan, ownedMarketplaceIds)
                  const on = speciesOf(p.species).id === sp.id
                  const tier = sp.skuId ? 'Pack' : sp.plan === 'free' ? '' : PLAN_LABEL[sp.plan]
                  return (
                    <button
                      key={sp.id}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      aria-label={allowed ? sp.name : `${sp.name}, included with ${tier}`}
                      title={allowed ? sp.name : `${sp.name}: included with ${tier}`}
                      onClick={() => {
                        if (!allowed) { flash(`The ${sp.name} comes with ${tier}.`); return }
                        if (!on) void write(shown.map((x) => (x.id === p.id ? { ...x, species: sp.id } : x)), `${p.name} is now a ${sp.name.toLowerCase()}`)
                      }}
                      className={`kl-btn-press relative flex flex-col items-center rounded-lg border pb-1 pt-1.5 transition-colors ${on ? 'border-fil/70 bg-fil/10' : 'border-line hover:border-lst'}`}
                    >
                      <span className={allowed ? '' : 'opacity-40 grayscale'}><Bolt pose="idle" size={30} headOnly paused species={sp.id} /></span>
                      <span className="mt-0.5 text-[10px] text-t2">{sp.name}</span>
                      {sp.skuId && <span className="absolute -left-1 -top-1.5 rounded bg-emerald-500 px-1 font-mono text-[8px] font-bold uppercase text-black">Owned</span>}
                      {!allowed && <span className="absolute -right-1 -top-1.5 rounded bg-fil px-1 font-mono text-[8.5px] font-semibold uppercase text-on-fil">{tier}</span>}
                    </button>
                  )
                })}
              </div>
              <OutfitPicker name={p.name} outfit={outfitOf(p)} ownedMarketplaceIds={ownedMarketplaceIds}
                onChange={(o, msg) => void write(shown.map((x) => (x.id === p.id ? { ...x, outfit: o } : x)), msg)} />
            </li>
          )
        })}
      </ul>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={add}
          className={`kl-btn-press rounded-lg border border-dashed px-3 py-1.5 text-[12px] ${shown.length < limit ? 'border-lst text-text hover:bg-white/[0.03]' : 'border-line text-mut'}`}>
          + Add a pet
        </button>
        <button
          type="button"
          onClick={() => void kalki().openExternal?.('https://www.getkalki.xyz/marketplace')}
          className="kl-btn-press inline-flex items-center gap-1.5 rounded-lg border border-fil/35 bg-fil/10 px-2.5 py-1.5 text-[11.5px] font-medium text-fil hover:bg-fil/20"
        >
          <ExternalLink size={12} /> Collect Pets &amp; Outfits
        </button>
        {shown.length >= limit && limit < 6 && (
          <span className="text-[11.5px] text-mut">{limit < 3 ? `More pets come with ${PLAN_LABEL.pro} and ${PLAN_LABEL.ultra}.` : `${PLAN_LABEL.ultra} keeps up to 6.`}</span>
        )}
        {away > 0 && <span className="text-[11.5px] text-mut">{away} more {away === 1 ? 'pet is' : 'pets are'} put away and will come back with a bigger plan.</span>}
      </div>
    </div>
  )
}

const GEAR: { key: Exclude<keyof PetOutfit, 'hoodie'>; label: string }[] = [
  { key: 'goggles', label: 'Goggles' },
  { key: 'watch', label: 'Watch' },
  { key: 'kicks', label: 'Sneakers' },
]

/** Hoodie colour and gear for one pet. Every plan can dress its pets up. */
function OutfitPicker({
  name,
  outfit,
  ownedMarketplaceIds = [],
  onChange,
}: {
  name: string
  outfit: PetOutfit
  ownedMarketplaceIds?: string[]
  onChange: (o: PetOutfit, message: string) => void
}) {
  const hoodieChoices = ALL_HOODIE_COLORS.filter((h) => !h.skuId || hoodieAllowed(h.id, ownedMarketplaceIds))
  return (
    <div className="mt-3 space-y-2 border-t border-line pt-2.5">
      <div className="flex items-center gap-2">
        <span className="w-12 shrink-0 text-[11px] text-mut">Hoodie</span>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={`Hoodie for ${name}`}>
          <button type="button" role="radio" aria-checked={outfit.hoodie === 'none'} title="No hoodie" aria-label="No hoodie"
            onClick={() => onChange({ ...outfit, hoodie: 'none' }, `${name} took the hoodie off`)}
            className={`kl-btn-press grid size-5 place-items-center rounded-full border text-[10px] leading-none text-mut ${outfit.hoodie === 'none' ? 'border-fil ring-2 ring-fil/40' : 'border-line hover:border-lst'}`}>
            ×
          </button>
          {(hoodieChoices.length ? hoodieChoices : HOODIE_COLORS).map((h) => (
            <button key={h.id} type="button" role="radio" aria-checked={outfit.hoodie === h.id} title={h.name} aria-label={`${h.name} hoodie`}
              onClick={() => onChange({ ...outfit, hoodie: h.id }, `${name} put on the ${h.name.toLowerCase()} hoodie`)}
              className={`kl-btn-press size-5 rounded-full border border-black/30 ${outfit.hoodie === h.id ? 'ring-2 ring-fil ring-offset-1 ring-offset-[var(--bg,#000)]' : 'hover:scale-110'}`}
              style={{ background: `linear-gradient(135deg, ${h.main} 55%, ${h.shade} 55%)` }} />
          ))}
        </div>
      </div>
      <div className="flex items-center gap-2">
        <span className="w-12 shrink-0 text-[11px] text-mut">Gear</span>
        <div className="flex flex-wrap gap-1.5">
          {GEAR.map((g) => (
            <button key={g.key} type="button" aria-pressed={outfit[g.key]}
              onClick={() => onChange({ ...outfit, [g.key]: !outfit[g.key] }, `${g.label} ${outfit[g.key] ? 'off' : 'on'}`)}
              className={`kl-btn-press rounded-md border px-2 py-0.5 text-[11px] ${outfit[g.key] ? 'border-fil/60 bg-fil/10 text-text' : 'border-line text-t2 hover:border-lst'}`}>
              {g.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
