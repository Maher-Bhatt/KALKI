import { useCallback, useEffect, useMemo, useState, type Dispatch, type SetStateAction } from 'react'
import { Check, ExternalLink, FolderUp, ImagePlus, Palette, RefreshCw, RotateCcw, Sparkles, Trash2 } from 'lucide-react'
import type { Plan } from '../../../../shared/entitlement'
import { DESKTOP_MARKETPLACE_THEMES } from '../../../../shared/marketplaceCatalog'
import { WelcomeGift } from '../onboarding/WelcomeGift'
import { usePlan } from '@/lib/plan'
import { SceneArt } from '../SceneBackdrop'
import { ACCENTS, PIXEL_THEMES, SCENES, THEMES, paletteAllowed, sceneAllowed, type CustomThemeManifest } from '@/lib/theme'
import { kalki, type Prefs } from '@/lib/bridge'
import { LiveShaderArt } from '@/components/scenes/LiveShaderScenes'
import { play } from '@/audio/sfx'
import { Group, Row, Searchable, Segmented } from './SettingsControls'

type CategoryKey = 'palettes' | 'workshop' | 'landscapes' | 'scenes' | 'library'

export function ThemesTab({
  prefs,
  plan,
  setPref,
  setPrefs,
  flash,
}: {
  prefs: Prefs
  plan: Plan
  setPref: (patch: Partial<Prefs>, message?: string) => Promise<void>
  setPrefs: Dispatch<SetStateAction<Prefs | null>>
  flash: (text: string) => void
}) {
  const { ownedMarketplaceIds, account } = usePlan()
  const [installedThemes, setInstalledThemes] = useState<CustomThemeManifest[]>([])
  const [category, setCategory] = useState<CategoryKey>(() => {
    if (prefs.scene) return 'scenes'
    if (prefs.customThemeId) {
      if (PIXEL_THEMES.some((t) => t.id === prefs.customThemeId)) return 'landscapes'
      if (DESKTOP_MARKETPLACE_THEMES.some((t) => t.id === prefs.customThemeId)) return 'workshop'
      return 'library'
    }
    return 'palettes'
  })
  const [query, setQuery] = useState('')
  const [syncingAll, setSyncingAll] = useState(false)

  const reloadLibrary = useCallback(async () => {
    const items = await kalki().themes?.list().catch(() => null)
    if (Array.isArray(items)) setInstalledThemes(items)
  }, [])

  useEffect(() => {
    void reloadLibrary()
    return kalki().themes?.onChanged((items) => setInstalledThemes(items ?? []))
  }, [reloadLibrary])

  const activeName = useMemo(() => {
    if (prefs.scene) return SCENES.find((s) => s.id === prefs.scene)?.name ?? 'Illustrated scene'
    if (prefs.customThemeId) {
      return (
        PIXEL_THEMES.find((p) => p.id === prefs.customThemeId)?.name
        ?? DESKTOP_MARKETPLACE_THEMES.find((t) => t.id === prefs.customThemeId)?.name
        ?? installedThemes.find((t) => t.id === prefs.customThemeId)?.name
        ?? 'Custom theme'
      )
    }
    if (prefs.palette) return THEMES.find((t) => t.id === prefs.palette)?.name ?? 'Palette'
    return prefs.theme === 'light' ? 'Light mode' : prefs.theme === 'dark' ? 'Dark mode' : 'Following Windows'
  }, [prefs, installedThemes])

  const needle = query.trim().toLowerCase()
  const filteredPalettes = useMemo(
    () => (needle ? THEMES.filter((t) => `${t.name} ${t.blurb} ${t.polarity}`.toLowerCase().includes(needle)) : THEMES),
    [needle],
  )
  const filteredScenes = useMemo(
    () => SCENES.filter((s) => s.id && (!needle || `${s.name} ${s.blurb}`.toLowerCase().includes(needle))),
    [needle],
  )
  const filteredLandscapes = useMemo(
    () => (needle ? PIXEL_THEMES.filter((t) => `${t.name} ${t.blurb}`.toLowerCase().includes(needle)) : PIXEL_THEMES),
    [needle],
  )
  const filteredLibrary = useMemo(
    () => (needle ? installedThemes.filter((t) => t.name.toLowerCase().includes(needle)) : installedThemes),
    [needle, installedThemes],
  )
  const filteredWorkshop = useMemo(
    () => (needle ? DESKTOP_MARKETPLACE_THEMES.filter((t) => `${t.name} ${t.subtitle} ${t.tags.join(' ')}`.toLowerCase().includes(needle)) : DESKTOP_MARKETPLACE_THEMES),
    [needle],
  )

  return (
    <div className="kl-content-in space-y-5">
      {account.phase === 'signedIn' && <WelcomeGift key={account.user.id} accountId={account.user.id} paused={prefs.lowEndMode} />}
      <Searchable keywords="theme themes palette palettes scene scenes landscape wallpaper appearance dark light system accent custom library">
        <div className="kl-set-row rounded-2xl border border-line bg-inset/75 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Palette size={15} className="text-fil" />
                <span className="text-[15px] font-semibold text-text">Theme Studio</span>
                <span className="rounded-full border border-fil/35 bg-fil/12 px-2.5 py-0.5 text-[11px] font-medium text-fil">
                  Active: {activeName}
                </span>
                {plan !== 'free' && (
                  <span className="rounded-full bg-sage/15 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-sage">
                    {plan === 'ultra' ? 'All themes included while Ultra is active' : 'Pro · 20% off packs'}
                  </span>
                )}
              </div>
              <p className="m-0 mt-1 text-[12px] text-mut">
                One-click themes across the desktop window and Dynamic Notch.
              </p>
            </div>
            {(prefs.customThemeId || prefs.scene || prefs.palette || prefs.accent) && (
              <button
                type="button"
                onClick={async () => {
                  play('tick')
                  const next = await kalki().prefs.set({ customThemeId: '', scene: '', palette: '', theme: 'system', accent: '' })
                  setPrefs(next)
                  flash('Reset to System theme')
                }}
                className="kl-btn-press inline-flex items-center gap-1.5 rounded-lg border border-line bg-raised px-3 py-1.5 text-[11.5px] text-t2 hover:text-text"
              >
                <RotateCcw size={12} /> Reset to System
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-subtle pt-3">
            <Segmented
              label="Appearance mode"
              value={prefs.customThemeId || prefs.palette || prefs.scene ? '' : prefs.theme}
              options={[['dark', 'Dark'], ['light', 'Light'], ['system', 'System']]}
              onChange={(v) => {
                if (!v) return
                void setPref(
                  { theme: v, palette: '', scene: '', customThemeId: '', accent: '' },
                  v === 'system' ? 'Following Windows' : `${v === 'light' ? 'Light' : 'Dark'} mode applied`,
                )
              }}
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void kalki().openExternal?.('https://www.getkalki.xyz/marketplace')}
                className="kl-btn-press inline-flex items-center gap-1.5 rounded-lg border border-fil/45 bg-fil/12 px-2.5 py-1.5 text-[11.5px] font-medium text-fil hover:bg-fil/20"
              >
                <ExternalLink size={12} /> Marketplace
              </button>
              <button
                type="button"
                disabled={syncingAll}
                onClick={async () => {
                  play('tick')
                  setSyncingAll(true)
                  await kalki().account.refresh?.().catch(() => undefined)
                  const res = await kalki().marketplace?.sync().catch(() => null)
                  await reloadLibrary()
                  setSyncingAll(false)
                  if (res && res.synced > 0) setCategory('library')
                  flash(res ? `Synced account (${res.synced} new pack${res.synced === 1 ? '' : 's'})` : 'Refreshed library')
                }}
                className="kl-btn-press inline-flex items-center gap-1.5 rounded-lg border border-line bg-raised px-2.5 py-1.5 text-[11.5px] text-t2 hover:text-text disabled:opacity-50"
              >
                <RefreshCw size={12} className={syncingAll ? 'animate-spin' : ''} /> Sync
              </button>
              <button
                type="button"
                onClick={async () => {
                  play('tick')
                  const res = await kalki().themes?.importWallpaper()
                  if (!res || res.cancelled) return
                  if (res.ok) {
                    const next = await kalki().prefs.get()
                    setPrefs(next)
                    await reloadLibrary()
                    setCategory('library')
                    flash(`Applied wallpaper: ${res.theme?.name}`)
                  } else {
                    flash(res.error || 'Wallpaper import failed')
                  }
                }}
                className="kl-btn-press inline-flex items-center gap-1.5 rounded-lg border border-line bg-raised px-2.5 py-1.5 text-[11.5px] text-t2 hover:text-text"
              >
                <ImagePlus size={12} /> Wallpaper
              </button>
              <button
                type="button"
                onClick={async () => {
                  play('tick')
                  const res = await kalki().themes?.importFile()
                  if (!res || res.cancelled) return
                  if (res.ok) {
                    const next = await kalki().prefs.get()
                    setPrefs(next)
                    await reloadLibrary()
                    setCategory('library')
                    flash(`Imported & applied: ${res.theme?.name}`)
                  } else {
                    flash(res.error || 'Import failed')
                  }
                }}
                className="kl-btn-press inline-flex items-center gap-1.5 rounded-lg border border-line bg-raised px-2.5 py-1.5 text-[11.5px] text-t2 hover:text-text"
              >
                <FolderUp size={12} /> Import Pack
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-1.5">
              {([
                ['palettes', `Palettes (${THEMES.length})`],
                ['workshop', `Workshop (${DESKTOP_MARKETPLACE_THEMES.length})`],
                ['landscapes', `Landscapes (${PIXEL_THEMES.length})`],
                ['scenes', `Scenes (${SCENES.filter((s) => s.id).length})`],
                ['library', `My Library (${installedThemes.length})`],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => { play('tick'); setCategory(key) }}
                  className={`rounded-lg px-3 py-1.5 text-[12px] font-medium transition-colors ${
                    category === key ? 'bg-fil text-on-fil' : 'border border-subtle bg-raised/70 text-t2 hover:text-text'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter themes…"
              aria-label="Filter themes"
              className="w-[180px] rounded-lg border border-line bg-raised px-2.5 py-1 text-[12px] text-text outline-none placeholder:text-faint"
            />
          </div>

          {category === 'palettes' && (
            <div className="kl-studio-grid pt-1">
              {filteredPalettes.map((t) => {
                const allowed = paletteAllowed(t.id, plan)
                const active = prefs.palette === t.id && !prefs.scene && !prefs.customThemeId
                return (
                  <button
                    type="button"
                    key={t.id}
                    disabled={!allowed}
                    aria-pressed={active}
                    className={`kl-pal-card rounded-xl border p-3 text-left ${active ? 'border-fil bg-fil/10' : 'border-line'}`}
                    title={t.blurb}
                    onClick={() => void setPref({ palette: t.id, theme: t.polarity, scene: '', customThemeId: '', accent: '' }, t.name)}
                  >
                    <div className="flex h-16 items-end gap-1 rounded-lg p-2" style={{ background: t.tokens.base }}>
                      {[t.tokens.raised, t.tokens.mut, t.tokens.fil, t.tokens.accent2].map((c, i) => (
                        <span key={i} className="h-7 flex-1 rounded-md" style={{ background: c }} />
                      ))}
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2 text-sm font-medium text-text">
                      <span className="truncate">{t.name}</span>
                      {active && <span className="text-[11px] text-fil">Active</span>}
                    </div>
                    <span className="text-xs text-mut">{allowed ? t.polarity : `${t.plan} required`}</span>
                  </button>
                )
              })}
            </div>
          )}

          {category === 'landscapes' && (
            <div className="kl-studio-grid pt-1">
              {filteredLandscapes.map((t) => {
                const selected = prefs.customThemeId === t.id && !prefs.scene
                return (
                  <button
                    type="button"
                    key={t.id}
                    aria-pressed={selected}
                    className={`kl-pal-card rounded-xl border p-2.5 text-left ${selected ? 'border-fil bg-fil/10' : 'border-line'}`}
                    onClick={() => void setPref({ customThemeId: t.id, scene: '', palette: '', theme: 'dark', accent: '' }, t.name)}
                  >
                    <LiveShaderArt spec={t.live!} mini className="aspect-video w-full rounded-lg" />
                    <div className="mt-2 flex items-center justify-between text-sm font-medium text-text">
                      <span>{t.name}</span>
                      {selected && <span className="text-xs text-fil">Active</span>}
                    </div>
                    <div className="mt-0.5 text-xs text-mut">{t.blurb}</div>
                  </button>
                )
              })}
            </div>
          )}

          {category === 'workshop' && (
            <div className="kl-studio-grid pt-1">
              {filteredWorkshop.map((wt) => {
                const isFreeOrOwned = wt.priceInr <= 0 || ownedMarketplaceIds.includes(wt.id) || plan === 'ultra'
                const active = prefs.customThemeId === wt.id && !prefs.scene
                const badgeText = wt.priceInr <= 0
                  ? 'Free'
                  : ownedMarketplaceIds.includes(wt.id)
                    ? 'Owned'
                    : plan === 'ultra'
                      ? 'Ultra Free'
                      : `₹${plan === 'pro' ? Math.round(wt.priceInr * 0.8) : wt.priceInr}`
                return (
                  <div key={wt.id} className={`overflow-hidden rounded-xl border ${active ? 'border-fil bg-fil/8' : 'border-line bg-raised/70'}`}>
                    <div className="relative aspect-video w-full overflow-hidden bg-inset">
                      <LiveShaderArt spec={wt.live} mini className="size-full" />
                      <span className="absolute left-2 top-2 rounded-full bg-black/80 px-2 py-0.5 font-mono text-[10px] uppercase text-white">
                        {badgeText}
                      </span>
                      {active && (
                        <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-fil px-2 py-0.5 font-mono text-[9px] font-semibold text-on-fil">
                          <Check size={9} /> Active
                        </span>
                      )}
                    </div>
                    <div className="p-2.5">
                      <div className="truncate text-[14px] font-semibold text-text">{wt.name}</div>
                      <div className="truncate text-[11px] text-mut">{wt.subtitle}</div>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        {isFreeOrOwned ? (
                          <button
                            type="button"
                            disabled={active}
                            onClick={() => void setPref({ customThemeId: wt.id, scene: '', theme: wt.polarity, accent: '' }, `Applied ${wt.name}`)}
                            className="kl-btn-press rounded-lg bg-fil px-2.5 py-1 text-[11.5px] font-semibold text-on-fil disabled:opacity-45"
                          >
                            {active ? 'Active' : 'Apply'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void kalki().openExternal?.(`https://www.getkalki.xyz/marketplace?item=${encodeURIComponent(wt.id)}`)}
                            className="kl-btn-press inline-flex items-center gap-1 rounded-lg border border-fil/45 bg-fil/12 px-2.5 py-1 text-[11.5px] font-medium text-fil hover:bg-fil/20"
                          >
                            <ExternalLink size={11} /> Unlock on Site
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {category === 'scenes' && (
            <div className="kl-studio-grid pt-1">
              {filteredScenes.map((t) => {
                const allowed = sceneAllowed(t.id, plan)
                const active = prefs.scene === t.id
                return (
                  <button
                    key={t.id}
                    type="button"
                    disabled={!allowed}
                    aria-pressed={active}
                    className={`kl-pal-card rounded-xl border p-2.5 text-left ${active ? 'border-fil bg-fil/10' : 'border-line'}`}
                    title={t.blurb}
                    onClick={() => void setPref({ scene: t.id, palette: '', customThemeId: '', theme: 'dark', accent: '' }, t.name)}
                  >
                    <div className="kl-scene-mini aspect-video overflow-hidden rounded-lg">
                      <SceneArt scene={t.id} className="size-full" />
                    </div>
                    <div className="mt-2 flex items-center justify-between text-sm font-medium text-text">
                      <span>{t.name}</span>
                      {active && <span className="text-xs text-fil">Active</span>}
                    </div>
                    <span className="text-xs text-mut">{allowed ? t.blurb : `${t.plan} required`}</span>
                  </button>
                )
              })}
            </div>
          )}

          {category === 'library' && (
            filteredLibrary.length === 0 ? (
              <div className="flex flex-col items-center gap-3 rounded-xl border border-subtle bg-panel/60 p-6 text-center text-[12.5px] text-mut">
                <Sparkles size={20} className="text-fil" />
                <p className="m-0 max-w-md">
                  No downloaded packs match right now. Grab free packs or Pro/Ultra themes on{' '}
                  <button
                    type="button"
                    onClick={() => void kalki().openExternal?.('https://www.getkalki.xyz/marketplace')}
                    className="font-semibold text-fil underline"
                  >
                    getkalki.xyz/marketplace
                  </button>
                  {' '}or import a custom wallpaper above.
                </p>
              </div>
            ) : (
              <div className="kl-studio-grid pt-1">
                {filteredLibrary.map((ct) => {
                  const active = prefs.customThemeId === ct.id && !prefs.scene
                  return (
                    <div key={ct.id} className={`overflow-hidden rounded-xl border ${active ? 'border-fil bg-fil/8' : 'border-line bg-raised/70'}`}>
                      <div className="relative aspect-video w-full overflow-hidden bg-inset">
                        {ct.live ? (
                          <LiveShaderArt spec={ct.live} mini className="size-full" />
                        ) : (
                          <div className="size-full" style={{ background: `linear-gradient(135deg, ${ct.tokens.void}, ${ct.tokens.raised}, ${ct.tokens.fil})` }} />
                        )}
                        <span className="absolute left-2 top-2 rounded-full bg-black/80 px-2 py-0.5 font-mono text-[10px] uppercase text-white">
                          {ct.live ? 'Live' : ct.polarity}
                        </span>
                        {active && (
                          <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-fil px-2 py-0.5 font-mono text-[9px] font-semibold text-on-fil">
                            <Check size={9} /> Active
                          </span>
                        )}
                      </div>
                      <div className="p-2.5">
                        <div className="truncate text-[14px] font-semibold text-text">{ct.name}</div>
                        <div className="mt-2 flex items-center justify-between gap-2">
                          <button
                            type="button"
                            disabled={active}
                            onClick={async () => {
                              const next = await kalki().prefs.set({ customThemeId: ct.id, scene: '', theme: ct.polarity, accent: '' })
                              setPrefs(next)
                              flash(`Applied ${ct.name}`)
                            }}
                            className="rounded-lg bg-fil px-2.5 py-1 text-[11px] font-medium text-on-fil disabled:opacity-50"
                          >
                            {active ? 'Active' : 'Apply Theme'}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const r = await kalki().themes?.remove(ct.id)
                              if (r?.themes) setInstalledThemes(r.themes)
                              flash(`Removed ${ct.name}`)
                            }}
                            aria-label={`Remove ${ct.name}`}
                            className="rounded-lg p-1 text-mut hover:bg-dng/15 hover:text-dng"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )
          )}
        </div>
      </Searchable>

      <Group title="Accent Color">
        <Row title="Highlight accent" hint="Golden hour is default. Used on primary buttons, rings, and active pills.">
          <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Accent colour">
            {ACCENTS.map((a) => {
              const on = (prefs.accent ?? '') === a.id
              return (
                <button
                  key={a.name}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  title={a.name}
                  aria-label={a.name}
                  onClick={() => void setPref({ accent: a.id }, `Accent: ${a.name}`)}
                  className={`kl-btn-press grid size-7 place-items-center rounded-full ring-offset-2 ring-offset-[var(--color-panel)] ${on ? 'ring-2 ring-[var(--color-text)]' : 'ring-1 ring-line hover:ring-lst'}`}
                  style={{ background: `radial-gradient(circle at 35% 30%, #fff6e6 0%, ${a.hex} 55%, ${a.hex} 100%)` }}
                >
                  {on && <span className="size-1.5 rounded-full bg-[#1a1008]/70" aria-hidden="true" />}
                </button>
              )
            })}
            <label className="ml-1 flex items-center gap-1.5 text-[11px] text-mut" title="Custom colour">
              <input
                type="color"
                aria-label="Custom accent colour"
                value={prefs.accent || '#f0a24f'}
                onChange={(e) => void setPref({ accent: e.target.value }, 'Accent saved')}
                className="size-7 cursor-pointer rounded-full border border-line bg-transparent p-0.5"
              />
              Custom
            </label>
          </div>
        </Row>
      </Group>
    </div>
  )
}
