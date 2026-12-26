import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_APPEARANCE, setupAppearance, effectivePalette,
  isPalette,
  isThemeMode,
  normalizeThemeId,
  PALETTES, PIXEL_THEMES, bundledLook,
  paletteAllowed,
  resolveMode,
  THEMES,
  validateThemeManifest,
} from '../src/shared/theme.ts'

test('system mode follows Windows; unknown modes are dark (the v2.0 default)', () => {
  assert.equal(resolveMode('system', true), 'dark')
  assert.equal(resolveMode('system', false), 'light')
  assert.equal(resolveMode('light', true), 'light')
  assert.equal(resolveMode('dark', false), 'dark')
  assert.equal(resolveMode(undefined, false), 'dark')
  assert.equal(isThemeMode('system'), true)
  assert.equal(isThemeMode('sepia'), false)
})

test('all fifteen built-in palettes are available without a subscription',()=>{
  assert.equal(THEMES.length,15)
  for(const t of PALETTES) for(const plan of [undefined,'free','pro','ultra']){
    assert.equal(paletteAllowed(t.id,plan),true)
    assert.equal(effectivePalette(t.id,plan),t.id)
  }
})

test('legacy palette aliases upgrade cleanly and unknown palettes fail closed', () => {
  assert.equal(normalizeThemeId('tokyo'), 'linear-indigo-glass')
  assert.equal(normalizeThemeId('graphite'), 'nordic-slate')
  assert.equal(effectivePalette('linear-indigo-glass', 'pro'), 'linear-indigo-glass')
  assert.equal(effectivePalette('tokyo', 'ultra'), 'linear-indigo-glass')
  assert.equal(effectivePalette('vampire-neon', 'free'), 'vampire-neon')
  assert.equal(isPalette('neon-fake'), false)
  assert.equal(paletteAllowed('neon-fake', 'ultra'), false)
  assert.equal(paletteAllowed(42, 'ultra'), false)
})

test('validateThemeManifest validates colors strictly and rejects injection', () => {
  const sample = THEMES[0]
  const ok = validateThemeManifest({
    schemaVersion: 1,
    appMinVersion: '2.4.2',
    id: sample.id,
    name: sample.name,
    tier: sample.plan,
    polarity: sample.polarity,
    tokens: sample.tokens,
  })
  assert.ok(ok)
  assert.equal(ok.id, sample.id)

  const bad = validateThemeManifest({
    id: 'bad-theme',
    name: 'Bad',
    tier: 'free',
    polarity: 'dark',
    tokens: { ...sample.tokens, fil: 'url(javascript:alert(1))' },
  })
  assert.equal(bad, null)

  const liveManifest = validateThemeManifest({
    schemaVersion: 1,
    appMinVersion: '2.4.2',
    id: 'mk85-arc-hud',
    name: 'MK-85 Arc HUD',
    tier: 'free',
    polarity: 'dark',
    tokens: sample.tokens,
    live: {
      preset: 'arc-reactor',
      bgTop: '#110506',
      bgBottom: '#1c090b',
      glowA: '#facc15',
      glowB: '#38bdf8',
      particleColor: '#67e8f9',
      scanlines: true,
      wallpaperUrl: 'javascript:alert(1)',
    },
  })
  assert.ok(liveManifest?.live)
  assert.equal(liveManifest?.live?.preset, 'arc-reactor')
  assert.equal(liveManifest?.live?.wallpaperUrl, undefined)
})

test('scenes: Free gets Campfire, Pro gets 5, Ultra gets all 12', async () => {
  const { SCENES, sceneAllowed, effectiveScene, isScene } = await import('../src/shared/theme.ts')
  assert.equal(SCENES.filter((s) => s.id && sceneAllowed(s.id, 'free')).length, 1)
  assert.equal(SCENES.filter((s) => s.id && sceneAllowed(s.id, 'pro')).length, 5)
  assert.equal(SCENES.filter((s) => s.id && sceneAllowed(s.id, 'ultra')).length, 12)
  assert.equal(sceneAllowed('campfire', 'free'), true)
  assert.equal(sceneAllowed('pookie', 'free'), false)
  assert.equal(sceneAllowed('pookie', 'pro'), true)
  assert.equal(sceneAllowed('rain', 'pro'), true)
  assert.equal(sceneAllowed('aurora', 'pro'), false)
  assert.equal(sceneAllowed('matrix', 'ultra'), true)
  assert.equal(effectiveScene('space', 'pro'), '')
  assert.equal(effectiveScene('space', 'ultra'), 'space')
  assert.equal(isScene('disco'), false)
})

test('notch shares scene styling with main, while pet/auth do not', async () => {
  const { sceneAppliesToWindow } = await import('../src/shared/theme.ts')
  assert.equal(sceneAppliesToWindow('main'), true)
  assert.equal(sceneAppliesToWindow('notch'), true)
  assert.equal(sceneAppliesToWindow('pet'), false)
  assert.equal(sceneAppliesToWindow('auth'), false)
})

test('notch always shows music while playing, and only peeks video/cinema', async () => {
  const { isVideoMediaKind, shouldShowNotchMediaPill } = await import('../src/shared/theme.ts')
  assert.equal(isVideoMediaKind('cinema'), true)
  assert.equal(isVideoMediaKind('video'), true)
  assert.equal(isVideoMediaKind('audio'), false)
  assert.equal(isVideoMediaKind(undefined), false)

  assert.equal(shouldShowNotchMediaPill(true, 'audio', false), true)
  assert.equal(shouldShowNotchMediaPill(true, undefined, false), true)
  assert.equal(shouldShowNotchMediaPill(false, 'audio', true), false)

  assert.equal(shouldShowNotchMediaPill(true, 'cinema', true), true)
  assert.equal(shouldShowNotchMediaPill(true, 'cinema', false), false)
  assert.equal(shouldShowNotchMediaPill(true, 'video', false), false)
})

test('every studio surface keeps small text and button labels readable', async () => {
  const { DESKTOP_MARKETPLACE_THEMES } = await import('../src/shared/marketplaceCatalog.ts')
  const { contrast,buttonInk,readable } = await import('../src/shared/finish.ts')
  for(const t of [...THEMES,...DESKTOP_MARKETPLACE_THEMES]){
    const v=t.tokens
    for(const surface of [v.base,v.panel,v.raised,v.overlay]){
      for(const ink of [v.text,v.t2,v.mut,v.faint,v.fil,v.ok,v.warn,v.dng]){
        assert.ok(contrast(ink,surface)>=4.5,t.id+' '+ink+' on '+surface)
      }
    }
    assert.ok(contrast(v.fil,v.onFil)>=4.5,t.id)
    for(const accent of ['#ffffff','#000000','#807575','#ffaa33']){
      const fill=readable(accent,[v.base,v.raised,v.panel],t.polarity==='light')
      assert.ok(contrast(fill,buttonInk(fill))>=4.5)
      assert.ok(contrast(fill,v.base)>=4.5)
    }
  }
})

test('store art is pinned to bundled records and paid themes require ownership or active Ultra', async()=>{
  const { DESKTOP_MARKETPLACE_THEMES,buildLocalMarketplaceThemeManifest,resolvePack }=await import('../src/shared/marketplaceCatalog.ts')
  for(const t of DESKTOP_MARKETPLACE_THEMES){
    const input=buildLocalMarketplaceThemeManifest(t.id)!
    assert.equal(Boolean(resolvePack(input,[])),t.priceInr===0)
    assert.deepEqual(resolvePack(input, [], 'ultra'), input)
    assert.equal(Boolean(resolvePack(input, [], 'pro')), t.priceInr === 0)
    assert.equal(resolvePack({...input,marketplaceId:'other'}, [], 'ultra'), null)
    assert.deepEqual(resolvePack({...input,name:'substitute',tokens:THEMES[0].tokens},[t.id]),input)
    assert.equal(resolvePack({...input,marketplaceId:'other'},[t.id],'ultra'),null)
  }
  const customWallpaper = {
    schemaVersion: 1,
    appMinVersion: '2.4.2',
    id: 'wp-my-sunset-1a2b',
    name: 'My Sunset',
    blurb: 'User wallpaper',
    author: 'User',
    tier: 'free',
    polarity: 'dark',
    tokens: THEMES[0].tokens,
  } as const
  assert.ok(resolvePack(customWallpaper, [], 'free'))
})

test('unlocked system mode follows Windows and local wallpaper imports do not fetch remote images',async()=>{
  const {resolveBuiltinTheme}=await import('../src/shared/theme.ts')
  assert.equal(resolveBuiltinTheme('','free','system',false).polarity,'light')
  assert.equal(resolveBuiltinTheme('','free','system',true).polarity,'dark')
  const pack=validateThemeManifest({...THEMES[0],id:'my-desk',live:{preset:'rain',wallpaperUrl:'https://example.invalid/a.png'}})
  assert.ok(pack)
  assert.equal(pack.live?.wallpaperUrl,undefined)
})

test('the four bundled landscapes have distinct live scenes and work without marketplace access', () => {
  assert.equal(PIXEL_THEMES.length,4)
  assert.equal(new Set(PIXEL_THEMES.map(t=>t.id)).size,4)
  for (const theme of PIXEL_THEMES) {
    assert.equal(bundledLook(theme.id)?.tier,'free')
    assert.equal(theme.live?.edition,theme.id)
    assert.ok(validateThemeManifest(theme))
  }
  assert.equal(bundledLook('untrusted-look'),undefined)
})

test('setup defaults to free Glacier Glass and switching does not leave a hidden override', () => {
  assert.deepEqual(setupAppearance('glacier-glass'), DEFAULT_APPEARANCE)
  assert.equal(effectivePalette(DEFAULT_APPEARANCE.palette, 'free'), 'glacier-glass')
  const last = bundledLook(setupAppearance('last-light').customThemeId)
  assert.equal(last?.name, 'Last Light')
  assert.equal(last?.tier, 'free')
  for (const id of ['dark', 'light', 'system'] as const) {
    assert.deepEqual(setupAppearance(id), { theme: id, palette: '', customThemeId: '', scene: '', accent: '' })
  }
})
