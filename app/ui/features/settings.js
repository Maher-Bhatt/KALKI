/** Settings — sectioned, progressively disclosed, backed by the real config.
 *
 *  Secrets are never rendered. The server masks every key in
 *  SECRET_SETTING_KEYS and returns a separate `secretStatus` map; this UI
 *  shows Set / Not set and writes a replacement value, never round-tripping a
 *  masked string back into /api/settings/save. */

import { h, mount, frag } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { settings as api, voice, backup, system, vault, desktop, petOverlay, screenTime, skills as skillsApi, learning as learningApi } from '../api/endpoints.js';
import { store, set, applyUi } from '../state/store.js';
import { skeletonRows, errorState, toggleSwitch, emptyState } from '../components/states.js';
import { openDialog, confirmDialog, promptDialog } from '../components/dialog.js';
import { ok, err } from '../state/toasts.js';
import { openDiagnostics } from './diagnostics.js';
import { shortcuts, label as keyLabel } from '../lib/keys.js';
import { PERSONAS, currentPersona } from '../lib/persona.js';
import { getPetState, savePetState, openPetSettings } from './pet.js';

const SECTIONS = [
  ['general', 'Profile'], ['briefing', 'Briefing'], ['screentime', 'Screen time'], ['pet', 'Pet'], ['appearance', 'Appearance'], ['voice', 'Voice'], ['models', 'Models'], ['skills', 'Skills'], ['learning', 'Learning'],
  ['memory', 'Memory'], ['integrations', 'Integrations'], ['privacy', 'Privacy'], ['security', 'Security'],
  ['performance', 'Performance'], ['shortcuts', 'Shortcuts'], ['backup', 'Backup'], ['advanced', 'Advanced'], ['about', 'About'],
];

const SECRET_KEYS = [
  ['GROQ_API_KEY', 'Groq'], ['OPENAI_API_KEY', 'OpenAI'], ['ANTHROPIC_API_KEY', 'Anthropic'],
  ['GEMINI_API_KEY', 'Google Gemini'], ['ELEVENLABS_API_KEY', 'ElevenLabs'],
  ['GITHUB_TOKEN', 'GitHub'], ['SHODAN_API_KEY', 'Shodan'], ['EMAIL_APP_PASSWORD', 'Email app password'],
];

const TTS_VOICE_PRESETS = [
  { id: 'en-US-AndrewMultilingualNeural', name: 'Andrew (Multilingual - Expressive & Natural)' },
  { id: 'en-US-AndrewNeural', name: 'Andrew (US - Confident)' },
  { id: 'en-GB-RyanNeural', name: 'Ryan (UK - Crisp)' },
  { id: 'en-US-BrianNeural', name: 'Brian (US - Deep & Clear)' },
  { id: 'en-US-GuyNeural', name: 'Guy (US - Authoritative)' },
  { id: 'en-US-TonyNeural', name: 'Tony (US - Casual & Friendly)' },
  { id: 'en-US-ChristopherNeural', name: 'Christopher (US - Conversational)' },
  { id: 'en-US-EricNeural', name: 'Eric (US - Smooth)' },
  { id: 'en-US-SteffanNeural', name: 'Steffan (US - Clear)' },
  { id: 'en-GB-ThomasNeural', name: 'Thomas (UK - Formal)' },
  { id: 'en-IN-PrabhatNeural', name: 'Prabhat (India - Natural)' },
  { id: 'en-US-JennyNeural', name: 'Jenny (US - Warm Female)' },
  { id: 'en-US-AriaNeural', name: 'Aria (US - Vibrant Female)' },
];

/* ── Screen time ── */

const st = { data: null, loading: false, error: null };

/* ── Skills ──────────────────────────────────────────────────────────── */

const sk = { data: null, loading: false, error: null, url: '' };

async function loadSkills() {
  sk.loading = true;
  const r = await skillsApi.list();
  sk.loading = false;
  sk.data = r.ok ? r.data : null;
  sk.error = r.ok ? null : (r.message || "Skills couldn't load.");
  renderFn();
}

function warnLine(text, bad = false) {
  return h('div.skill-warn' + (bad ? '.bad' : ''), null, icon(bad ? 'close' : 'alert', 14), h('span', null, text));
}

async function previewSkill(source) {
  const r = await skillsApi.preview(source);
  if (!r.ok) { err(r.detail || r.message, r.detail); return; }
  const p = r.data;
  const blocked = !p.review.ok;
  const { close } = openDialog({
    title: blocked ? "This skill can't be installed" : `Install “${p.name || 'skill'}”?`,
    description: p.description || 'No description.',
    width: '40rem',
    body: h('div.col.g12', null,
      h('div.xs.mut', null, `From: ${p.source}`),
      ...p.review.problems.map((t) => warnLine(t, true)),
      ...p.review.warnings.map((t) => warnLine(t)),
      !blocked ? warnLine('KALKI only follows the written instructions below. It never runs scripts from a skill, and anything that needs your approval still asks first.') : null,
      p.replaces ? warnLine('A skill with this name is installed already. Installing replaces it.') : null,
      h('div.xs.mut', null, 'Instructions'),
      h('div.skill-instr', null, p.instructions || '(empty)'),
    ),
    actions: [
      h('button.btn.btn-secondary', { type: 'button', onClick: () => close() }, blocked ? 'Close' : 'Cancel'),
      blocked ? null : h('button.btn.btn-primary', {
        type: 'button',
        onClick: async () => {
          const res = await skillsApi.install(source);
          if (res.ok) { ok(`Skill “${p.name}” installed`); close(); sk.url = ''; loadSkills(); } else err(res.detail || res.message, res.detail);
        },
      }, 'Install'),
    ],
  });
}

function skillsSection() {
  if (!sk.data && !sk.loading && !sk.error) loadSkills();
  if (sk.error) return [errorState({ title: "Skills couldn't load", message: sk.error, onRetry: () => { sk.error = null; loadSkills(); } })];
  if (!sk.data) return [h('div.card', null, skeletonRows(3))];
  const { installed, available } = sk.data;

  const rows = installed.map((s) => h('div.skill-row', null,
    h('div.grow.col.g4', null,
      h('div.sm', { style: { fontWeight: 600 } }, s.name),
      h('div.xs.mut', null, s.description),
      h('div.xs.mut', null, `${s.source === 'Included with KALKI' ? 'Included with KALKI' : 'From ' + s.source} · used ${s.uses || 0} time${s.uses === 1 ? '' : 's'}`),
      ...(s.warnings || []).map((t) => warnLine(t))),
    h('div.row.g8', null,
      toggleSwitch({
        checked: !!s.enabled, label: `Use ${s.name}`,
        onClick: async () => { const r = await skillsApi.toggle(s.id, !s.enabled); if (r.ok) { ok(s.enabled ? `${s.name} is off` : `${s.name} is on`); loadSkills(); } else err(r.message, r.detail); },
      }),
      h('button.btn.gh', {
        type: 'button',
        onClick: async () => {
          const r = await skillsApi.view(s.id);
          if (!r.ok) { err(r.message, r.detail); return; }
          const { close } = openDialog({ title: r.data.name, description: r.data.description, width: '40rem',
            body: h('div.skill-instr', null, r.data.instructions),
            actions: [h('button.btn.btn-primary', { type: 'button', onClick: () => close() }, 'Close')] });
        },
      }, 'View'),
      h('button.icon-btn', {
        type: 'button', 'aria-label': `Remove ${s.name}`, title: 'Remove',
        onClick: async () => {
          if (!await confirmDialog({ title: `Remove ${s.name}?`, description: 'You can install it again later.', confirmLabel: 'Remove' })) return;
          const r = await skillsApi.remove(s.id);
          if (r.ok) { ok('Skill removed'); loadSkills(); } else err(r.message, r.detail);
        },
      }, icon('trash', 14)))));

  const urlInput = h('input.input.grow', { type: 'url', placeholder: 'https://github.com/owner/repo/tree/main/my-skill', value: sk.url,
    onInput: (e) => { sk.url = e.target.value; } });

  return [
    h('div.card.col.g12', null,
      h('div.row.sb', null, h('h2', null, 'Skills'), h('span.chip.sub', null, `${installed.filter((s) => s.enabled).length} on`)),
      h('div.sub', null, 'Skills teach KALKI how you like certain jobs done: planning trips, writing emails, studying. When a request matches a skill, KALKI follows its instructions. Skills use the open Agent Skills format (a folder with a SKILL.md), so you can add ones from GitHub.'),
      installed.length ? h('div', null, ...rows) : h('div.sm.mut', null, 'No skills yet. Add one below.'),
    ),
    available.length ? h('div.card.col.g12', null,
      h('h2', null, 'Included with KALKI'),
      ...available.map((b) => h('div.skill-row', null,
        h('div.grow.col.g4', null, h('div.sm', { style: { fontWeight: 600 } }, b.name), h('div.xs.mut', null, b.description)),
        h('button.btn', { type: 'button', onClick: () => previewSkill({ builtin: b.builtinFolder }) }, 'Add')))) : null,
    h('div.card.col.g12', null,
      h('h2', null, 'Add a skill'),
      h('div.sub', null, 'Paste a GitHub link to a skill folder or its SKILL.md. You see the whole skill, and anything that looks risky, before it is installed.'),
      h('div.row.g8', null, urlInput,
        h('button.btn.pri', { type: 'button', onClick: () => { if (!sk.url.trim()) { err('Paste a link first'); return; } previewSkill({ url: sk.url.trim() }); } }, 'Preview')),
      h('div.row.g8', null,
        h('button.btn.gh', {
          type: 'button',
          onClick: () => {
            let ta;
            const { close } = openDialog({ title: 'Paste a SKILL.md', width: '40rem',
              body: h('textarea.textarea', { rows: 12, placeholder: '---\nname: my-skill\ndescription: What it does and when to use it.\n---\n\nInstructions…', ref: (el) => { ta = el; } }),
              actions: [h('button.btn.btn-secondary', { type: 'button', onClick: () => close() }, 'Cancel'),
                h('button.btn.btn-primary', { type: 'button', onClick: () => { const text = ta.value.trim(); if (!text) return; close(); previewSkill({ text }); } }, 'Preview')] });
          },
        }, 'Paste SKILL.md instead')),
      h('div.xs.mut', null, 'KALKI never runs scripts that come with a skill, and a skill can never skip an approval.'),
    ),
  ];
}

/* ── Learning: feedback, lessons, smarter Auto and benchmarks ────────── */

const ls = { data: null, loading: false, error: null, reflecting: false, poll: null };

async function loadLearning() {
  ls.loading = true;
  const r = await learningApi.overview();
  ls.loading = false;
  ls.data = r.ok ? r.data : null;
  ls.error = r.ok ? null : (r.message || "Learning couldn't load.");
  clearTimeout(ls.poll);
  if (ls.data?.running?.running) ls.poll = setTimeout(loadLearning, 1500);
  renderFn();
}

async function setLearning(patch, message) {
  const r = await learningApi.settings(patch);
  if (r.ok) { ok(message); loadLearning(); } else err(r.message, r.detail);
}

function secs(ms) { return ms == null ? '–' : `${(ms / 1000).toFixed(ms < 10000 ? 1 : 0)} s`; }

function benchCard(d) {
  const run = d.bench;
  const running = d.running?.running;
  const pct = running && d.running.total ? Math.round((d.running.done / d.running.total) * 100) : 0;
  const rec = d.recommendation;
  const table = run ? h('table.bench-table', null,
    h('thead', null, h('tr', null, h('th', null, 'AI'), h('th', null, 'Score'), h('th', null, 'Tasks'), h('th', null, 'Typical speed'))),
    h('tbody', null, ...run.results.slice().sort((a, b) => b.score - a.score).map((r) => h('tr', null,
      h('td', null, r.label),
      h('td.mono', null, `${r.passed}/${r.total}`),
      h('td', null, ...r.tasks.map((t) => h('span.bench-dot' + (t.ok ? '.ok' : '.no'), { title: `${t.label}: ${t.ok ? 'passed' : (t.error ? 'error' : 'failed')}` }))),
      h('td.mono', null, secs(r.medianMs)))))) : null;
  return h('div.card.col.g12', null,
    h('div.row.sb', null, h('h2', null, 'Benchmark'),
      h('button.btn' + (running ? '' : '.pri'), { type: 'button', disabled: running, onClick: async () => {
        const r = await learningApi.benchmark();
        if (r.ok) { ok(`Testing ${r.data.models.join(', ')}`); loadLearning(); } else err(r.detail || r.message, r.detail);
      } }, running ? 'Running…' : (run ? 'Run again' : 'Run benchmark'))),
    h('div.sub', null, `Tests every AI you have set up on ${d.tasks.length} everyday KALKI tasks (${d.tasks.map((t) => t.label.toLowerCase()).join(', ')}), graded automatically, and times each answer. It uses a little of each AI's quota.`),
    running ? h('div.col.g8', null, h('div.meter', null, h('i', { style: { width: `${pct}%` } })), h('div.xs.mut', null, `${d.running.done} of ${d.running.total} · ${d.running.current || ''}`)) : null,
    table,
    rec ? h('div.sm', null, `Best answers: ${rec.best}. Fastest good one: ${rec.fastest}.`) : null,
    run ? h('div.xs.mut', null, `Last run ${new Date(run.ts * 1000).toLocaleString()} · ${d.benchHistory.length} run${d.benchHistory.length === 1 ? '' : 's'} saved`) : (running ? null : h('div.sm.mut', null, 'No benchmark yet.')),
  );
}

function learningSection() {
  if (!ls.data && !ls.loading && !ls.error) loadLearning();
  if (ls.error) return [errorState({ title: "Learning couldn't load", message: ls.error, onRetry: () => { ls.error = null; loadLearning(); } })];
  if (!ls.data) return [h('div.card', null, skeletonRows(3))];
  const d = ls.data;
  const fb = d.feedback;

  const lessonRows = d.lessons.map((l) => h('div.li', null,
    h('span.sm.grow', null, l.text),
    h('button.btn.gh', { type: 'button', onClick: async () => {
      const text = await promptDialog({ title: 'Edit lesson', label: 'Lesson', value: l.text, confirmLabel: 'Save' });
      if (text == null) return;
      const r = await learningApi.lesson({ id: l.id, text });
      if (r.ok) { ok('Lesson saved'); loadLearning(); } else err(r.detail || r.message, r.detail);
    } }, 'Edit'),
    h('button.icon-btn', { type: 'button', 'aria-label': 'Delete lesson', title: 'Delete', onClick: async () => {
      const r = await learningApi.lesson({ id: l.id, delete: true });
      if (r.ok) { ok('Lesson deleted'); loadLearning(); } else err(r.message, r.detail);
    } }, icon('trash', 14))));

  return [
    h('div.card.col.g12', null,
      h('div.row.sb', null, h('h2', null, 'Learn from my feedback'), h('span.chip' + (d.learn ? '.ok' : '.sub'), null, d.learn ? 'On' : 'Off')),
      h('div.sub', null, 'Rate replies with thumbs up or down in Ask. Every few ratings KALKI turns them into short lessons about how you like answers, and follows them from then on. Lessons can only change style and content, never approvals or safety. Everything stays on this PC.'),
      row('Learn from my feedback', d.learn ? 'Lessons are used in every reply.' : 'Lessons are kept but not used.', toggleSwitch({
        checked: d.learn, label: 'Learn from my feedback',
        onClick: () => setLearning({ learn: !d.learn }, d.learn ? 'KALKI stopped using lessons' : 'KALKI will use its lessons'),
      })),
      h('div.xs.mut', null, `${fb.total} rating${fb.total === 1 ? '' : 's'} (${fb.up} up, ${fb.down} down)` + (d.learn && fb.total ? ` · new lessons after ${fb.untilNextLesson || 5} more` : '')),
    ),
    h('div.card.col.g12', null,
      h('div.row.sb', null, h('h2', null, 'What KALKI has learned'), h('span.xs.mut', null, `${d.lessons.length} lesson${d.lessons.length === 1 ? '' : 's'}`)),
      d.lessons.length ? h('div.col', null, ...lessonRows) : h('div.sm.mut', null, fb.total ? 'No lessons yet. Update them now, or rate a few more replies.' : 'Nothing yet. Rate some replies in Ask to teach KALKI your preferences.'),
      h('div.row.g8', null,
        h('button.btn', { type: 'button', disabled: ls.reflecting || !fb.total, onClick: async () => {
          ls.reflecting = true; renderFn();
          const r = await learningApi.reflect();
          ls.reflecting = false;
          if (r.ok) ok(r.data.added?.length ? `Learned ${r.data.added.length} new lesson${r.data.added.length === 1 ? '' : 's'}` : 'Lessons are up to date');
          else err(r.detail || r.message, r.detail);
          loadLearning();
        } }, ls.reflecting ? 'Learning…' : 'Update lessons now'),
        h('button.btn.gh', { type: 'button', onClick: async () => {
          const text = await promptDialog({ title: 'Add a lesson', label: 'For example: Keep replies under 5 lines unless I ask for detail', value: '', confirmLabel: 'Add' });
          if (!text) return;
          const r = await learningApi.lesson({ text });
          if (r.ok) { ok('Lesson added'); loadLearning(); } else err(r.detail || r.message, r.detail);
        } }, 'Add a lesson'),
        fb.total ? h('button.btn.gh', { type: 'button', onClick: async () => {
          if (!await confirmDialog({ title: 'Forget all ratings?', description: 'Your lessons stay until you delete them.', confirmLabel: 'Forget ratings' })) return;
          const r = await learningApi.clear({});
          if (r.ok) { ok('Ratings forgotten'); loadLearning(); } else err(r.message, r.detail);
        } }, 'Forget ratings') : null),
    ),
    h('div.card.col.g12', null,
      h('h2', null, 'Smarter Auto'),
      h('div.sub', null, 'When the model is set to Auto, KALKI uses your latest benchmark: the best-scoring AI for hard questions, the fastest good one for quick chats. It also skips an AI that keeps failing right now.'),
      row('Use benchmark results', d.routing ? 'On' : 'Off. Auto uses its fixed order.', toggleSwitch({
        checked: d.routing, label: 'Use benchmark results',
        onClick: () => setLearning({ routing: !d.routing }, d.routing ? 'Auto uses its fixed order' : 'Auto will use benchmark results'),
      })),
    ),
    benchCard(d),
  ];
}

async function loadScreenTime() {
  st.loading = true;
  const r = await screenTime.overview();
  st.loading = false;
  st.data = r.ok ? r.data : null;
  st.error = r.ok ? null : (r.message || "Screen time couldn't load.");
  renderFn();
}

function hm(sec) {
  const m = Math.round((sec || 0) / 60);
  if (m < 1) return sec > 0 ? '<1m' : '0m';
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`;
}

async function setScreenTime(patch, message) {
  if (await save(patch, message)) loadScreenTime();
}

function screenTimeStatus(status) {
  if (!status.available) return ['.sub', 'Not available on this PC'];
  if (!status.enabled) return ['.sub', 'Off'];
  if (status.pausedUntil) {
    const t = new Date(status.pausedUntil * 1000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    return ['.warn', `Paused until ${t}`];
  }
  return ['.ok', 'Counting'];
}

function showStoredScreenTime() {
  screenTime.raw().then((r) => {
    if (!r.ok) { err(r.message || "Couldn't read the stored data", r.detail); return; }
    openDialog({
      title: 'What screen time stores',
      description: `This is the whole file, kept only on this PC: ${r.data.file}`,
      width: 'min(680px, 94vw)',
      body: h('pre.pre-out', { style: { maxHeight: '60vh', overflow: 'auto', whiteSpace: 'pre-wrap' } },
        JSON.stringify(r.data.data, null, 2) || '{}'),
    });
  });
}

function screenTimeSection() {
  if (!st.data && !st.loading && !st.error) loadScreenTime();
  if (st.error) return [errorState({ title: "Screen time couldn't load", message: st.error, onRetry: () => { st.error = null; loadScreenTime(); } })];
  if (!st.data) return [h('div.card', null, skeletonRows(3))];
  const { status, week } = st.data;
  const [chipCls, chipText] = screenTimeStatus(status);
  const max = Math.max(1, ...week.days.map((d) => d.total));
  const excluded = status.excluded || [];

  const dayRows = week.days.map((d) => {
    const label = new Date(d.date + 'T12:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' });
    return h('div.st-day', null,
      h('span.xs.mut', { style: { width: '4.5rem' } }, label),
      h('div.meter.grow', null, h('i', { style: { width: `${(d.total / max) * 100}%` } })),
      h('span.xs.mono', { style: { width: '4.5rem', textAlign: 'right' } }, hm(d.total)),
      d.total ? h('button.icon-btn', {
        type: 'button', 'aria-label': `Delete ${label}`, title: 'Delete this day',
        onClick: async () => {
          if (!await confirmDialog({ title: `Delete screen time for ${label}?`, description: "This can't be undone.", confirmLabel: 'Delete' })) return;
          const r = await screenTime.clear(d.date);
          if (r.ok) { ok('Day deleted'); loadScreenTime(); } else err(r.message, r.detail);
        },
      }, icon('trash', 14)) : h('span', { style: { width: '28px' } }));
  });

  const appRows = week.topApps.map((a) => h('div.li', null,
    h('span.sm.grow', null, a.app.replace(/\.exe$/i, '')),
    h('span.xs.mut', null, a.category),
    h('span.xs.mono', { style: { minWidth: '4rem', textAlign: 'right' } }, hm(a.seconds)),
    h('button.btn.gh', {
      type: 'button',
      onClick: async () => {
        const name = a.app.toLowerCase().endsWith('.exe') ? a.app.toLowerCase() : `${a.app.toLowerCase()}.exe`;
        if (!await confirmDialog({ title: `Stop tracking ${a.app}?`, description: 'Its stored time is deleted too.', confirmLabel: 'Stop tracking' })) return;
        if (await save({ SCREEN_TIME_EXCLUDED: [...excluded, name] }, `${a.app} won't be tracked`)) {
          await screenTime.forget(a.app);
          loadScreenTime();
        }
      },
    }, 'Exclude')));

  return [
    h('div.card.col.g12', null,
      h('div.row.sb', null, h('h2', null, 'Tracking'), h('span.chip' + chipCls, null, chipText)),
      h('div.sub', null, 'Counts how long each app is in front, by category. Only app names and minutes per day are kept, on this PC. Window titles are never stored, and time while you are away (2 minutes without keyboard or mouse) or the PC sleeps does not count.'),
      row('Track screen time', status.enabled ? 'On' : 'Off. Nothing is recorded.', toggleSwitch({
        checked: status.enabled, label: 'Track screen time',
        onClick: () => setScreenTime({ SCREEN_TIME_ENABLED: !status.enabled }, status.enabled ? 'Screen time is off' : 'Screen time is on'),
      })),
      status.enabled ? row('Pause', 'Stop counting for a while without turning it off.',
        status.pausedUntil
          ? h('button.btn', { type: 'button', onClick: async () => { const r = await screenTime.resume(); if (r.ok) { ok('Counting again'); loadScreenTime(); } else err(r.message, r.detail); } }, 'Resume')
          : h('div.row.g8', null, ...[[60, '1 hour'], [240, '4 hours']].map(([m, label]) => h('button.btn', {
            type: 'button',
            onClick: async () => { const r = await screenTime.pause(m); if (r.ok) { ok(`Paused for ${label}`); loadScreenTime(); } else err(r.message, r.detail); },
          }, label)))) : null
    ),
    h('div.card.col.g12', null,
      h('div.row.sb', null, h('h2', null, 'This week'), h('span.xs.mut', null, `${hm(week.total)} total`)),
      week.total ? h('div.col.g8', null, ...dayRows) : h('div.sm.mut', null, status.enabled ? 'Nothing recorded yet this week.' : 'Turn on tracking to see your week here.'),
      week.topApps.length ? h('h3.sm', { style: { marginTop: '8px' } }, 'Top apps') : null,
      ...appRows
    ),
    h('div.card.col.g12', null,
      h('h2', null, 'Your data'),
      row('Keep for', 'Older days are deleted automatically.',
        h('select.select', {
          style: { maxWidth: '9rem' }, 'aria-label': 'Keep screen time for',
          onChange: (e) => setScreenTime({ SCREEN_TIME_RETENTION_DAYS: Number(e.target.value) }, 'Saved'),
        }, ...[7, 30, 90, 365].map((d) => h('option', { value: d, selected: status.retentionDays === d }, d === 365 ? '1 year' : `${d} days`)))),
      row('Not tracked', excluded.length ? null : 'Use Exclude next to an app to stop tracking it.',
        h('div.row.g8', { style: { flexWrap: 'wrap', justifyContent: 'flex-end' } }, ...excluded.map((app) => h('button.chip', {
          type: 'button', title: `Track ${app} again`, 'aria-label': `Track ${app} again`,
          onClick: () => setScreenTime({ SCREEN_TIME_EXCLUDED: excluded.filter((x) => x !== app) }, `${app} will be tracked again`),
        }, app.replace(/\.exe$/i, ''), icon('close', 12))))),
      h('div.row.g8', { style: { marginTop: '6px' } },
        h('button.btn', { type: 'button', onClick: showStoredScreenTime }, 'See what is stored'),
        h('button.btn.warn', {
          type: 'button',
          onClick: async () => {
            if (!await confirmDialog({ title: 'Delete all screen time?', description: "Every recorded day is deleted. This can't be undone.", confirmLabel: 'Delete all' })) return;
            const r = await screenTime.clear();
            if (r.ok) { ok(`Deleted ${r.data.removedDays} day${r.data.removedDays === 1 ? '' : 's'} of screen time`); loadScreenTime(); } else err(r.message, r.detail);
          },
        }, 'Delete all'))
    ),
  ];
}

/* ── Device location (for weather) ── */

let locationBusy = false;
let locationResult = null;

function locationText() {
  const r = locationResult;
  if (locationBusy) return 'Asking Windows…';
  if (!r) return 'Not checked yet.';
  if (!r.ok) return r.reason || "Windows couldn't find this PC.";
  const place = [r.city, r.state, r.country].filter(Boolean).join(', ');
  return `${place || `${r.latitude.toFixed(2)}, ${r.longitude.toFixed(2)}`} · within about ${r.accuracy_m} m (${r.source === 'WiFi' ? 'Wi-Fi' : r.source})`;
}

async function findLocation() {
  locationBusy = true;
  renderFn();
  const r = await api.deviceLocation(true);
  locationBusy = false;
  locationResult = r.ok ? r.data : { ok: false, reason: r.message };
  if (locationResult.ok) ok('Found this PC'); else err("Couldn't find this PC", locationResult.reason);
  renderFn();
}

const BRIEFING_PARTS = [
  ['calendar', 'Calendar', "Today's events from Google Calendar."],
  ['reminders', 'Reminders', "Reminders due today."],
  ['tasks', 'Tasks', 'Your open tasks, top three first.'],
  ['mail', 'Mail', 'Unread mail, and which looks important. Needs your mail set up.'],
  ['sites', 'Watched sites', 'Whether the sites you watch are up. Checks them live.'],
  ['screen_time', 'Screen time', "Yesterday's screen time by category."],
  ['weather', 'Weather', 'Needs your location below.'],
];

let active = 'general';
let renderFn = () => {};

export function openSettingsSection(name) {
  if (name && SECTIONS.some(([id]) => id === name)) active = name;
}

if (typeof window !== 'undefined') {
  window.addEventListener('kalki:online', () => {
    if (store.settings.error || !store.settings.values) {
      loadSettings();
    }
  });
}

export async function loadSettings() {
  set('settings', { loading: true });
  const r = await api.get();
  if (!r.ok) { set('settings', { loading: false, error: r }); return; }
  set('settings', {
    loading: false, error: null,
    values: r.data.settings || {},
    secretStatus: r.data.secretStatus || {},
    meta: {
      cacheSize: r.data.cacheSize,
      googleConfigured: r.data.googleConfigured,
      spotifyConfigured: r.data.spotifyConfigured,
    },
  });
}

async function save(patch, message = 'Saved') {
  set('settings', { saving: true });
  const r = await api.save(patch);
  set('settings', { saving: false });
  if (r.ok) { ok(message); Object.assign(store.settings.values, patch); renderFn(); }
  else err(r.message, r.detail);
  return r.ok;
}

/* ── Building blocks ─────────────────────────────────────────────────── */

function row(label, desc, control) {
  if (desc) {
    return h('div.row.sb', { style: { margin: '8px 0' } },
      h('div', null, h('div.sm', null, label), h('div.xs.mut', null, desc)),
      control
    );
  }
  return h('div.row.sb', { style: { margin: '8px 0' } }, h('span.sm', null, label), control);
}

function toggleRow(label, desc, key, onChange) {
  const checked = key === 'THEME_GLOW' ? store.settings.values[key] !== false : !!store.settings.values[key];
  const toggle = toggleSwitch({
    checked,
    label,
    onClick: () => {
      const newVal = !checked;
      if (onChange) onChange(newVal); else save({ [key]: newVal });
    },
  });
  if (desc) {
    return h('div.row.sb', { style: { margin: '8px 0' } }, h('div', null, h('div.sm', null, label), h('div.xs.mut', null, desc)), toggle);
  }
  return h('div.row.sb', { style: { margin: '8px 0' } }, h('span.sm', null, label), toggle);
}

function textRow(label, desc, key, placeholder) {
  const input = h('input.input', {
    style: { maxWidth: '16rem' }, 'aria-label': label, placeholder,
    value: store.settings.values[key] || '',
    onChange: (e) => save({ [key]: e.target.value }),
  });
  if (desc) {
    return h('div.row.sb', { style: { margin: '8px 0' } }, h('div', null, h('div.sm', null, label), h('div.xs.mut', null, desc)), input);
  }
  return h('div.row.sb', { style: { margin: '8px 0' } }, h('span.sm', null, label), input);
}

/** A row of buttons where exactly one is chosen. options: [[value, label], ...] */
function choiceRow(label, desc, current, options, onPick) {
  const group = h('div.seg', { role: 'radiogroup', 'aria-label': label, style: { justifyContent: 'flex-end', flexWrap: 'nowrap', flexShrink: '0' } },
    ...options.map(([value, text]) => h('button.btn' + (value === current ? '.a' : ''), {
      type: 'button', role: 'radio', 'aria-checked': String(value === current),
      onClick: () => { if (value !== current) onPick(value); },
    }, text)));
  return row(label, desc, group);
}

function personalityCard() {
  const values = store.settings.values;
  const persona = currentPersona(values);
  const [, personaLabel, personaDesc] = PERSONAS.find(([id]) => id === persona);
  const humor = [0, 1, 2].includes(values.HUMOR_LEVEL) ? values.HUMOR_LEVEL : 1;
  const length = ['short', 'normal', 'detailed'].includes(values.REPLY_LENGTH) ? values.REPLY_LENGTH : 'normal';
  const notes = typeof values.BEHAVIOR_NOTES === 'string' ? values.BEHAVIOR_NOTES : '';
  const counter = h('div.xs.mut', { style: { textAlign: 'right' } }, `${notes.length}/800`);
  return h('div.card.col.g12', null,
    h('h2', null, 'Personality'),
    h('div.sub', null, 'How KALKI talks to you in chat, voice and Telegram.'),
    choiceRow('Persona', personaDesc, persona, PERSONAS.map(([id, text]) => [id, text]),
      (id) => save({ PERSONA: id, ROAST_MODE: id === 'savage' }, `KALKI is now ${PERSONAS.find(([p]) => p === id)[1]}`)),
    choiceRow('Humour', 'How playful KALKI is.', humor, [[0, 'None'], [1, 'Light'], [2, 'High']],
      (v) => save({ HUMOR_LEVEL: v }, 'Humour saved')),
    choiceRow('Reply length', 'How much KALKI says when it answers.', length,
      [['short', 'Short'], ['normal', 'Normal'], ['detailed', 'Detailed']],
      (v) => save({ REPLY_LENGTH: v }, 'Reply length saved')),
    h('div', { style: { margin: '8px 0' } },
      h('label.sm', { for: 'behavior-notes' }, 'Your notes for KALKI'),
      h('div.xs.mut', null, `Anything ${personaLabel} should know, like what to call you or topics to avoid.`),
      h('textarea.textarea', {
        id: 'behavior-notes', rows: 3, maxlength: 800, placeholder: 'For example: call me Boss, keep answers about code short.',
        value: notes, style: { marginTop: '6px', width: '100%' },
        onInput: (e) => { counter.textContent = `${e.target.value.length}/800`; },
        onChange: (e) => save({ BEHAVIOR_NOTES: e.target.value.slice(0, 800) }, 'Notes saved'),
      }),
      counter)
  );
}

function secretRow([key, label]) {
  const statusText = store.settings.secretStatus?.[key];
  const isSet = typeof statusText === 'boolean'
    ? statusText
    : typeof statusText === 'string'
      ? /set|configured|present|ok|true/i.test(statusText)
      : Boolean(store.settings.values?.[key]);

  return h('div.li', null,
    h('span', { style: { flex: '1' } }, label),
    h('span.chip' + (isSet ? '.ok' : ''), null, isSet ? 'Set' : 'Not set'),
    h('button.btn', {
      type: 'button',
      onClick: async () => {
        const v = await promptDialog({ title: `${label} key`, label: 'Paste the key. It is stored encrypted in the secure vault and never displayed in plain text.', confirmLabel: 'Save key' });
        if (!v) return;
        if (await save({ [key]: v }, `${label} key saved`)) {
          if (!store.settings.secretStatus) store.settings.secretStatus = {};
          store.settings.secretStatus[key] = true;
          loadSettings();
        }
      },
    }, isSet ? 'Replace' : 'Add key')
  );
}

/* ── Sections ────────────────────────────────────────────────────────── */

let settingsQuery = '';

/** Every setting that matches, from every section. A card whose own title matches stays
 *  whole. Otherwise only its matching rows stay. */
function searchResults(query) {
  const words = query.trim().toLowerCase().split(/\s+/);
  const matches = (node) => {
    const text = node.textContent.toLowerCase();
    return words.every((w) => text.includes(w));
  };
  const out = [];
  for (const [id, label] of SECTIONS) {
    const kept = [];
    const body = SECTION_BODY[id]?.() || [];
    for (const card of [body].flat(4).filter(Boolean)) {
      if (!(card instanceof Element)) continue;
      const title = card.querySelector(':scope > h2');
      if (matches(h('div', null, label)) || (title && matches(title))) { kept.push(card); continue; }
      const rows = [...card.children].filter((child) => child.matches('.row, .li'));
      const hits = rows.filter(matches);
      if (!hits.length) continue;
      rows.filter((row) => !hits.includes(row)).forEach((row) => row.remove());
      kept.push(card);
    }
    if (kept.length) out.push(h('h2.settings-group', null, label), ...kept);
  }
  return out.length ? out : [emptyState({ iconName: 'search', title: 'No settings match', body: `Nothing matches "${query.trim()}".` })];
}

const SECTION_BODY = {
  general: () => [
    h('div.card.col.g12', null,
      h('h2', null, 'Profile'),
      textRow('Your name', 'How KALKI refers to you.', 'OWNER_NAME', 'Name'),
      textRow('Preferred address', 'What KALKI calls you out loud.', 'OWNER_TITLE', 'For example: boss, or leave empty'),
      textRow('City', 'Used for weather, time and local context.', 'OWNER_CITY', 'City'),
      textRow('State', null, 'OWNER_STATE', 'State'),
      textRow('Country', null, 'OWNER_COUNTRY', 'Country')
    ),
    personalityCard()
  ],

  briefing: () => {
    const chosen = Array.isArray(store.settings.values.BRIEFING_SECTIONS)
      ? store.settings.values.BRIEFING_SECTIONS : ['calendar', 'reminders', 'tasks', 'sites'];
    const sectionRow = ([id, label, desc]) => row(label, desc, toggleSwitch({
      checked: chosen.includes(id),
      label,
      onClick: () => {
        const next = chosen.includes(id) ? chosen.filter((s) => s !== id) : [...chosen, id];
        save({ BRIEFING_SECTIONS: next }, chosen.includes(id) ? `${label} removed from the briefing` : `${label} added to the briefing`);
      },
    }));
    return [
      h('div.card.col.g12', null,
        h('h2', null, 'What the briefing covers'),
        h('div.sub', null, 'Shown on Today and read aloud when you say "brief me". Each part is fetched on its own, so one that fails never stops the rest.'),
        ...BRIEFING_PARTS.map(sectionRow)
      ),
      h('div.card.col.g12', null,
        h('h2', null, 'When it plays'),
        toggleRow('Brief me when I start my PC', 'The first time KALKI starts or your PC wakes each day, it reads your briefing aloud once you are at the keyboard.', 'BRIEFING_ON_START'),
        toggleRow('Start KALKI when I sign in to Windows', 'Needed for the briefing when your PC starts. Takes effect the next time KALKI opens.', 'AUTO_START'),
        row('Hear it now', null, h('button.btn', {
          type: 'button',
          onClick: async () => { const r = await system.command('brief me'); if (!r.ok) err(r.message, r.detail); },
        }, h('i', { 'data-i': 'play' }), 'Read my briefing'))
      ),
      h('div.card.col.g12', null,
        h('h2', null, 'Location for weather'),
        h('div.sub', null, "Windows finds this PC with GPS or nearby Wi-Fi, never your IP address. The position is only sent to Open-Meteo for the weather and to OpenStreetMap to name your city, and isn't saved."),
        toggleRow("Use this PC's location", 'Updated every 30 minutes while KALKI runs.', 'USE_DEVICE_LOCATION',
          (val) => { save({ USE_DEVICE_LOCATION: val }, val ? "KALKI will use this PC's location" : 'Location is off'); if (val) findLocation(); }),
        row('Where am I', locationText(),
          h('button.btn', { type: 'button', disabled: locationBusy, onClick: findLocation }, locationBusy ? 'Finding…' : 'Find now')),
        h('div.xs.mut', null, 'Or enter coordinates yourself. They are used when location is off.'),
        textRow('Latitude', 'For example 19.07', 'LATITUDE', 'Latitude'),
        textRow('Longitude', 'For example 72.88', 'LONGITUDE', 'Longitude')
      ),
    ];
  },

  screentime: () => screenTimeSection(),
  skills: () => skillsSection(),
  learning: () => learningSection(),

  pet: () => {
    const petState = getPetState();
    let overlayRunning = false;
    const statusChip = h('span.chip.sub', null, 'Checking status...');
    const actionBtn = h('button.btn', { type: 'button', disabled: true }, '...');

    const checkStatus = async () => {
      try {
        const res = await petOverlay.status();
        overlayRunning = !!(res?.data?.running ?? res?.running);
        statusChip.textContent = overlayRunning ? 'On' : 'Off';
        statusChip.className = 'chip ' + (overlayRunning ? 'ok' : 'sub');
        actionBtn.disabled = false;
        actionBtn.textContent = overlayRunning ? 'Close' : 'Open';
        actionBtn.className = 'btn ' + (overlayRunning ? 'warn' : 'pri');
      } catch (e) {
        statusChip.textContent = 'Off';
        statusChip.className = 'chip sub';
        actionBtn.disabled = false;
        actionBtn.textContent = 'Open';
        actionBtn.className = 'btn pri';
      }
    };
    checkStatus();

    actionBtn.onclick = async () => {
      actionBtn.disabled = true;
      actionBtn.textContent = 'Working...';
      try {
        const target = !overlayRunning;
        let res = null;
        if (window.pywebview?.api?.toggle_pet) {
          res = await desktop.togglePet(target);
        } else {
          res = await petOverlay.set(target);
        }
        if (res && res.ok !== false) {
          const now = res.data?.running ?? res.running;
          overlayRunning = typeof now === 'boolean' ? now : target;
          ok(overlayRunning ? 'The pet is on your desktop' : 'The desktop pet is closed');
        } else {
          err(res?.error || "The desktop pet couldn't be changed");
        }
      } catch (e) {
        err("The desktop pet couldn't be changed", e.message);
      }
      checkStatus();
    };

    return [
      h('div.card.col.g12', null,
        h('h2', null, 'Your pet'),
        h('div.sub', null, 'It shows when KALKI is working, needs your approval, or has finished.'),
        row('Show in Ask', petState.enabled ? `${petState.name} is showing` : 'Hidden',
          h('button.btn', {
            type: 'button',
            onClick: () => {
              savePetState({ enabled: !petState.enabled });
              renderFn();
            },
          }, petState.enabled ? 'Hide' : 'Show')
        ),
        row('Character and name', `${petState.name}`,
          h('button.btn.pri', { type: 'button', onClick: () => openPetSettings() }, 'Choose your pet')
        )
      ),
      h('div.card.col.g12', null,
        h('h2', null, 'On your desktop'),
        h('div.sub', null, 'A small floating pet that stays visible over other windows, so you can see when KALKI needs you.'),
        row('Desktop pet', 'Click it to ask something or open KALKI. Drag it to move it.',
          h('div.row.g8', null, statusChip, actionBtn)
        ),
        toggleRow(
          'Start with KALKI',
          'Off by default.',
          'ENABLE_DESKTOP_PET',
          (val) => {
            save({ ENABLE_DESKTOP_PET: val });
            ok(val ? 'The desktop pet will start with KALKI' : "The desktop pet won't start with KALKI");
          }
        )
      )
    ];
  },

  appearance: () => [
    h('div.card.col.g12', null,
      h('h2', null, 'Theme and layout'),
      row('Theme', 'Dark is the flagship. Light is designed separately, not inverted.',
        h('select.select', {
          style: { maxWidth: '10rem' }, 'aria-label': 'Theme',
          onChange: (e) => { store.ui.theme = e.target.value; applyUi(); save({ THEME_MODE: e.target.value }); },
        }, ...['dark', 'light'].map((t) => h('option', { value: t, selected: store.ui.theme === t }, t)))),
      row('Motion', 'Turning motion off keeps every state legible — only movement is removed.',
        h('select.select', {
          style: { maxWidth: '10rem' }, 'aria-label': 'Motion',
          onChange: (e) => { store.ui.motion = e.target.value; applyUi(); save({ THEME_MOTION: e.target.value === 'off' ? 0 : 1 }); },
        }, h('option', { value: 'auto', selected: store.ui.motion === 'auto' }, 'Follow system'),
           h('option', { value: 'off', selected: store.ui.motion === 'off' }, 'Off'))),
      row('Density', 'Compact fits more on smaller windows.',
        h('select.select', {
          style: { maxWidth: '10rem' }, 'aria-label': 'Density',
          onChange: (e) => { store.ui.density = e.target.value; applyUi(); renderFn(); },
        }, ...['comfortable', 'compact'].map((d) => h('option', { value: d, selected: store.ui.density === d }, d)))),
      toggleRow('Presence intensity', 'How brightly KALKI\u2019s filament reads at rest.', 'THEME_GLOW')
    )
  ],

  voice: () => [
    h('div.card.col.g12', null,
      h('h2', null, 'Speech output'),
      row('Output device', 'KALKI speaks replies unless this is off.',
        h('div.row.g8', null,
          h('span.chip' + (store.status?.ttsProbeError ? '.warn' : '.ok'), null,
            store.status?.ttsProbeError ? 'Audio device problem' : (store.status?.ttsProvider || 'edge')),
          h('button.btn', {
            type: 'button',
            onClick: async () => {
              const r = await voice.testTts('KALKI is ready.');
              if (r.ok) ok('Test phrase sent'); else err(r.message, r.detail);
            },
          }, 'Test voice')
        )
      ),
      row('Listening', 'Hands-free listens for "Hey KALKI" all the time. Push-to-talk keeps the microphone off until you press the mic button.',
        h('select.select', {
          style: { maxWidth: '14rem' }, 'aria-label': 'Listening mode',
          onChange: (e) => save({ LISTEN_MODE: e.target.value }, e.target.value === 'always' ? 'KALKI now listens for "Hey KALKI"' : 'Push-to-talk is on'),
        }, ...[['always', 'Hands-free: "Hey KALKI"'], ['push', 'Push-to-talk']].map(([v, label]) =>
          h('option', { value: v, selected: (store.settings.values.LISTEN_MODE || 'always') === v }, label)))),
      toggleRow('Use the Windows voice if the natural voice fails', 'Otherwise KALKI stays silent when the online voice service is down.', 'TTS_WINDOWS_FALLBACK'),
      toggleRow("Keep KALKI's volume up", "If KALKI's own volume in the Windows Volume Mixer is at 0 or muted, turn it back up before speaking.", 'TTS_FIX_APP_VOLUME'),
      row('Voice', 'How KALKI sounds when it speaks (Andrew, Ryan, Brian, Guy, Tony, etc.).',
        h('select.select', {
          style: { maxWidth: '24rem', width: '100%' }, 'aria-label': 'Voice identity',
          onChange: (e) => save({ TTS_VOICE: e.target.value }),
        }, ...(() => {
          const cur = store.settings.values.TTS_VOICE || 'en-US-AndrewMultilingualNeural';
          const hasCur = TTS_VOICE_PRESETS.some((v) => v.id === cur);
          const list = hasCur ? TTS_VOICE_PRESETS : [{ id: cur, name: `Custom (${cur})` }, ...TTS_VOICE_PRESETS];
          return list.map((v) => h('option', { value: v.id, selected: cur === v.id }, v.name));
        })())
      ),
      row('Rate', 'Relative speed, e.g. +0% or -10%.',
        h('input.input', {
          style: { maxWidth: '8rem' }, 'aria-label': 'Rate', placeholder: '+0%',
          value: store.settings.values.TTS_RATE || '+0%',
          onChange: (e) => save({ TTS_RATE: e.target.value }),
        })
      ),
      row('Pitch', 'Relative pitch, e.g. +0Hz.',
        h('input.input', {
          style: { maxWidth: '8rem' }, 'aria-label': 'Pitch', placeholder: '+0Hz',
          value: store.settings.values.TTS_PITCH || '+0Hz',
          onChange: (e) => save({ TTS_PITCH: e.target.value }),
        })
      )
    ),
    h('div.card.col.g12', null,
      h('h2', null, 'Microphone'),
      row('Microphone access', store.status?.listenerPaused ? 'Released — other apps can use it.' : 'KALKI\u2019s listener holds the microphone.',
        h('button.btn', {
          type: 'button',
          onClick: async () => {
            const r = store.status?.listenerPaused ? await voice.resume() : await voice.pause();
            if (r.ok) ok(store.status?.listenerPaused ? 'Microphone reclaimed' : 'Microphone released');
            else err(r.message, r.detail);
          },
        }, store.status?.listenerPaused ? 'Reclaim microphone' : 'Release microphone')
      ),
      store.status?.listenerCapabilityNotice
        ? h('div.sm.t2', { style: { color: 'var(--warn)' } }, icon('info', 16), ' ', store.status.listenerCapabilityNotice)
        : null
    )
  ],

  models: () => [
    h('div.card.col.g12', null,
      h('h2', null, 'Default models'),
      h('div.sub', { style: { marginBottom: '6px' } }, 'KALKI routes to the first available provider when a role is set to auto, and falls back to a local Ollama model when the network is down.'),
      ...['MODEL_CHAT', 'MODEL_VISION', 'MODEL_CODING', 'MODEL_VOICE'].map((k) =>
        row(k.replace('MODEL_', '').toLowerCase(), null,
          h('select.select', {
            style: { maxWidth: '16rem' }, 'aria-label': k,
            onChange: (e) => save({ [k]: e.target.value }),
          }, ...['auto', ...store.models.available.filter((m) => m !== 'auto')].map((m) =>
            h('option', { value: m, selected: (store.settings.values[k] || 'auto') === m }, m)))
        )
      )
    ),
    h('div.card', null,
      h('h2', null, 'Provider keys'),
      h('div.sub', { style: { marginBottom: '6px' } }, 'KALKI never shows a saved key. Replace one to change it.'),
      ...SECRET_KEYS.slice(0, 5).map(secretRow)
    ),
    h('div.card', null,
      h('div.row.sb', null, h('h2', null, 'Usage'), h('span.xs.mut', null, 'Local on this machine')),
      h('div.sub', { style: { marginBottom: '6px' } }, 'Tokens and latency recorded per model on this machine.'),
      h('button.btn', { type: 'button', onClick: showMetrics }, 'View usage')
    ),
    h('div.card.col.g12', null,
      h('h2', null, 'Connection'),
      h('div.sub', { style: { marginBottom: '6px' } }, 'Verify your API keys and network access.'),
      h('button.btn.pri', {
        type: 'button',
        style: { alignSelf: 'flex-start' },
        onClick: async (e) => {
          const btn = e.currentTarget;
          const orig = btn.innerHTML;
          btn.disabled = true;
          btn.textContent = 'Testing...';
          const r = await api.test();
          if (r.ok && r.data.groq === 'OK') {
            btn.classList.add('is-success');
            btn.innerHTML = '&#10003; Connected';
            setTimeout(() => { btn.classList.remove('is-success'); btn.innerHTML = orig; btn.disabled = false; }, 2000);
          } else {
            err(r.message || 'Connection failed', r.detail || (r.data && r.data.groq !== 'OK' ? `Groq: ${r.data.groq}` : 'Unknown'));
            btn.innerHTML = orig;
            btn.disabled = false;
          }
        },
      }, 'Test connection')
    )
  ],

  memory: () => [
    h('div.card.col.g12', null,
      h('h2', null, 'Storage'),
      row('Stored memories', `${store.memory.items.length} on this machine.`,
        h('button.btn', { type: 'button', onClick: () => location.hash = '#/memory' }, 'Open memory')
      ),
      toggleRow('Cloud sync', 'Encrypt and mirror memory to your configured cloud target.', 'CLOUD_SYNC_ENABLED')
    )
  ],

  integrations: () => {
    const m = store.settings.meta;
    const card = (name, connected, desc, connect) => h('div.li', null,
      h('div', { style: { flex: '1', minWidth: '0' } },
        h('div.nm', null, name),
        h('div.xs.mut', null, connected ? 'Connected' : desc),
      ),
      h('span.chip' + (connected ? '.ok' : ''), null, connected ? 'OK' : 'Not set'),
      h('button.btn', { type: 'button', onClick: connect }, connected ? 'Reconnect' : 'Connect')
    );
    return [
      h('div.card', null,
        h('h2', null, 'Services'),
        h('div.sub', { style: { marginBottom: '6px' } }, 'Connect external services for rich context.'),
        card('Google Calendar', m.googleConfigured, 'KALKI can\u2019t read your day.',
          async () => { const r = await api.setupTool('google'); r.ok ? ok('Setup opened in a new window') : err(r.message, r.detail); }),
        card('Spotify', m.spotifyConfigured, 'Playback controls stay hidden.',
          async () => { const r = await api.setupTool('spotify'); r.ok ? ok('Setup opened in a new window') : err(r.message, r.detail); }),
        card('GitHub', !!store.settings.values.GITHUB_TOKEN, 'Surfaces notifications.',
          async () => { const v = await promptDialog({ title: 'GitHub token', label: 'A personal access token with notification scope.' }); if (v) { await save({ GITHUB_TOKEN: v }); loadSettings(); } })
      ),
      h('div.card.col.g12', null,
        h('h2', null, 'Music'),
        row('Plays music with', 'On Automatic: Spotify if connected, then Apple Music if installed, then YouTube Music.',
          h('select.select', {
            style: { maxWidth: '12rem' }, 'aria-label': 'Music app',
            onChange: (e) => save({ MUSIC_APP: e.target.value }, 'Music app saved'),
          }, ...[['auto', 'Automatic'], ['spotify', 'Spotify'], ['apple_music', 'Apple Music'], ['youtube', 'YouTube Music']]
            .map(([v, label]) => h('option', { value: v, selected: (store.settings.values.MUSIC_APP || 'auto') === v }, label))))
      ),
      h('div.card.col.g12', null,
        h('h2', null, 'Email integration'),
        textRow('Email address', 'Used for the inbox digest.', 'EMAIL_ADDRESS', 'you@example.com'),
        secretRow(['EMAIL_APP_PASSWORD', 'Email app password'])
      )
    ];
  },

  privacy: () => [
    h('div.card.col.g12', null,
      h('h2', null, 'Local first'),
      h('div.sm.t2', null, 'KALKI runs entirely on this machine. Conversations, memory, tasks, notes and vault entries never leave it unless you connect an integration or enable cloud sync.'),
      toggleRow('Anonymous telemetry', 'Crash and usage counts only. No conversation content, ever.', 'TELEMETRY_ENABLED'),
      row('Privacy terms', null,
        h('button.btn.gh', { type: 'button', onClick: () => window.open('https://github.com/Maher-Bhatt/KALKI/blob/main/PRIVACY.md', '_blank', 'noreferrer') }, 'Open PRIVACY.md'))
    )
  ],

  security: () => [
    h('div.card.col.g12', null,
      h('h2', null, 'Access & Auth'),
      h('div.sm.t2', null, 'The local API is bound to 127.0.0.1 and authenticated with a per-install token stored in your user data folder. Only the KALKI window and its own helper processes can reach it.'),
      row('Credential vault', 'Hardware-bound encrypted storage for logins KALKI manages.',
        h('button.btn', { type: 'button', onClick: openVault }, 'Open vault')),
      toggleRow('Lock the PC after repeated abuse', 'If you keep insulting KALKI, it warns you and then locks Windows.', 'MOOD_LOCK_ENABLED'),
      toggleRow('Confirm dangerous actions', 'Ask before workflows that shut down, restart or delete.', 'REQUIRE_DANGEROUS_CONFIRMATION'),
      row('Security workspace', 'Show the advanced security tools in the navigation rail.',
        toggleSwitch({
          checked: !!store.ui.securityEnabled,
          label: 'Security workspace',
          onClick: () => { store.ui.securityEnabled = !store.ui.securityEnabled; applyUi(); window.dispatchEvent(new CustomEvent('kalki:nav-changed')); },
        }))
    )
  ],

  performance: () => [
    h('div.card.col.g12', null,
      h('h2', null, 'System load'),
      h('div.sm.t2', null, 'KALKI runs in a conservative WebView2 configuration with GPU compositing disabled, so heavy visual effects are off by default. These are safe to leave alone.'),
      toggleRow('CPU alerts', 'Speak a warning when this machine is under sustained load.', 'CPU_ALERTS_ENABLED'),
      row('Cached data', store.settings.meta.cacheSize ? `${store.settings.meta.cacheSize} in the local data folder.` : 'Local data folder.',
        h('button.btn', {
          type: 'button',
          onClick: async () => {
            if (!(await confirmDialog({ title: 'Clear cached data?', description: 'Removes temporary files. Memory, tasks and settings are untouched.', confirmLabel: 'Clear cache', danger: false }))) return;
            const r = await api.clearCache();
            r.ok ? (ok('Cache cleared'), loadSettings()) : err(r.message, r.detail);
          },
        }, 'Clear cache'))
    )
  ],

  shortcuts: () => [
    h('div.card.col.g12', null,
      h('h2', null, 'Keyboard shortcuts'),
      ...shortcuts().map((s) => row(s.description, null, h('kbd', null, keyLabel(s.combo))))
    )
  ],

  backup: () => [
    h('div.card.col.g12', null,
      h('h2', null, 'Local backup'),
      row('Create a backup', 'Writes memory, tasks, notes and settings to a single archive.',
        h('button.btn', {
          type: 'button',
          onClick: async () => { const r = await backup.create(); r.ok ? ok(r.data.path ? `Backup written to ${r.data.path}` : 'Backup created') : err(r.message, r.detail); },
        }, 'Create backup')),
      row('Restore from a backup', 'Replaces local data with an archive you choose.',
        h('button.btn', {
          type: 'button',
          onClick: async () => {
            const path = await promptDialog({ title: 'Restore a backup', label: 'Full path to the backup archive', confirmLabel: 'Restore' });
            if (!path) return;
            if (!(await confirmDialog({ title: 'Replace local data?', description: 'Current memory, tasks and settings will be overwritten.', confirmLabel: 'Restore' }))) return;
            const r = await backup.restore(path);
            r.ok ? (ok('Restored — reloading'), setTimeout(() => location.reload(), 1200)) : err(r.message, r.detail);
          },
        }, 'Restore')),
      row('Export settings', 'Downloads your configuration as JSON. Secrets are masked.',
        h('a.btn.gh', { href: api.exportUrl, download: 'kalki_config_backup.json' }, 'Export JSON'))
    ),
    h('div.card.col.g12', null,
      h('h2', null, 'Cloud Sync'),
      row('Restore from cloud', 'Pull memory and history from your configured cloud target.',
        h('button.btn', {
          type: 'button',
          onClick: async () => { const r = await backup.cloudRestore(); r.ok ? ok('Cloud restore finished') : err(r.message, r.detail); },
        }, 'Restore from cloud'))
    )
  ],

  advanced: () => [
    h('div.card.col.g12', null,
      h('h2', null, 'Developer tools'),
      row('Diagnostics', 'Live status payload, recent API calls and voice state.',
        h('button.btn', { type: 'button', onClick: openDiagnostics }, 'Open diagnostics')),
      h('div.rule'),
      secretRow(['SHODAN_API_KEY', 'Shodan']),
      h('div.rule'),
      row('Reset all settings', 'Restores defaults. Memory, tasks and notes are kept.',
        h('button.btn', {
          type: 'button',
          style: { color: 'var(--dng)' },
          onClick: async () => {
            if (!(await confirmDialog({ title: 'Reset every setting?', description: 'Your configuration returns to defaults. Memory, tasks and notes are not touched.', confirmLabel: 'Reset settings' }))) return;
            const r = await api.reset();
            r.ok ? (ok('Settings reset — reloading'), setTimeout(() => location.reload(), 1200)) : err(r.message, r.detail);
          },
        }, 'Reset settings'))
    )
  ],

  about: () => [
    h('div.card.col.g12', null,
      h('h1', { style: { fontSize: '20px', margin: '0' } }, 'KALKI'),
      h('div.sm.t2', null, 'A personal intelligence environment that runs on your own machine. Conversation, voice, memory, tasks and controlled system access, behind one local API.'),
      row('Version', null, h('span.mono.mut', { id: 'about-version' }, store.settings.values.CURRENT_VERSION || '—')),
      row('Platform', null, h('span.mono.mut', null, store.status?.platform || '—')),
      row('Uptime', null, h('span.mono.mut', null, store.status ? `${Math.round((store.status.uptimeSec || 0) / 60)} min` : '—')),
      h('div.rule'),
      h('div.row.g8', null,
        h('button.btn', { type: 'button', onClick: () => system.support() }, 'Support the project'),
        h('a.btn.gh', { href: 'https://github.com/Maher-Bhatt/KALKI', target: '_blank', rel: 'noreferrer' }, 'Source on GitHub'),
      )
    )
  ],
};

async function showMetrics() {
  const r = await system.metrics();
  const m = (r && r.ok && r.data && r.data.metrics) ? r.data.metrics : {};
  const totalCalls = m.total_calls || 0;
  const promptTokens = m.total_prompt_tokens || 0;
  const compTokens = m.total_completion_tokens || 0;
  const totalTokens = promptTokens + compTokens;
  const costUsd = typeof m.total_cost_usd === 'number' ? m.total_cost_usd.toFixed(4) : '0.0000';
  const avgLatency = typeof m.avg_latency_ms === 'number' ? Math.round(m.avg_latency_ms) : 0;

  const modelEntries = Object.entries(m).filter(([k, v]) =>
    !['total_calls', 'total_prompt_tokens', 'total_completion_tokens', 'total_cost_usd', 'avg_latency_ms', 'daily'].includes(k) &&
    typeof v === 'object' && v !== null
  );

  const statCard = (title, val, subtitle) => h('div.card.col.g4', { style: { flex: '1 1 120px', padding: '12px', background: 'var(--raised)' } },
    h('div.xs.mut', null, title),
    h('div.h2', { style: { fontSize: '18px', fontWeight: '700', color: 'var(--text)' } }, String(val)),
    subtitle ? h('div.xs.faint', null, subtitle) : null
  );

  let dlgClose = null;
  const body = h('div.col.g16', null,
    h('div.row.g12', { style: { flexWrap: 'wrap' } },
      statCard('Total Calls', totalCalls.toLocaleString(), `${avgLatency}ms avg latency`),
      statCard('Total Tokens', totalTokens.toLocaleString(), `${promptTokens.toLocaleString()} in / ${compTokens.toLocaleString()} out`),
      statCard('Est. Cost', `$${costUsd}`, 'Local usage tracking')
    ),
    h('div.card.col.g8', null,
      h('div.row.sb', null,
        h('strong', { style: { fontSize: '13px' } }, 'Activity by Model'),
        h('span.xs.mut', null, `${modelEntries.length} models tracked`)
      ),
      modelEntries.length === 0
        ? h('div.sm.mut', { style: { padding: '8px 0' } }, 'Telemetry logs start recording automatically as you converse with AI models.')
        : h('div.col.g6', null,
            ...modelEntries.map(([modName, stats]) => h('div.li', { style: { padding: '6px 8px', borderRadius: '6px', background: 'var(--inset)' } },
              h('div.col', { style: { flex: 1, minWidth: 0 } },
                h('strong.sm', { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, modName),
                h('span.xs.mut', null, `${((stats.prompt_tokens || 0) + (stats.completion_tokens || 0)).toLocaleString()} tokens • ${Math.round(stats.avg_latency_ms || 0)}ms`)
              ),
              h('span.chip.ok', null, `${stats.calls || 0} calls`)
            ))
          )
    )
  );

  const dlg = openDialog({
    title: 'Model Usage & Performance',
    description: 'Recorded locally on this machine. Never shared or uploaded.',
    width: '34rem',
    body,
    actions: [
      h('button.btn.pri', { type: 'button', onClick: () => dlg.close() }, 'Done')
    ]
  });
}

async function openVault() {
  let labelEl, userEl, passEl;
  const submit = async () => {
    const entry = { label: labelEl.value.trim(), username: userEl.value.trim(), password: passEl.value };
    if (!entry.label) { labelEl.focus(); return; }
    const r = await vault.save(entry);
    if (r.ok) { ok('Saved to the vault'); close(); } else err(r.message, r.detail);
  };
  const { close } = openDialog({
    title: 'Credential vault',
    description: 'Encrypted with a key bound to this machine. Entries are never shown in the interface once saved.',
    width: '30rem',
    body: h('div.col.g12', null,
      h('div.field', null, h('label', { for: 'v-label' }, 'Label'), h('input.input', { id: 'v-label', ref: (el) => { labelEl = el; } })),
      h('div.field', null, h('label', { for: 'v-user' }, 'Username'), h('input.input', { id: 'v-user', ref: (el) => { userEl = el; } })),
      h('div.field', null, h('label', { for: 'v-pass' }, 'Password'), h('input.input', { id: 'v-pass', type: 'password', ref: (el) => { passEl = el; } })),
    ),
    actions: [
      h('button.btn.gh', { type: 'button', onClick: () => close() }, 'Cancel'),
      h('button.btn.pri', { type: 'button', onClick: submit }, 'Save entry'),
    ],
    initialFocus: '#v-label',
  });
}

export function settingsView() {
  const main = h('div.view-body.scroll');
  const aside = h('div.view-body.scroll');
  const viewObj = { main, aside, render: () => {} };

  const searchBox = h('input.input', {
    type: 'search',
    placeholder: 'Search settings',
    'aria-label': 'Search settings',
    style: { maxWidth: '20rem' },
    onInput: (e) => { settingsQuery = e.target.value; renderFn(); e.target.focus(); },
  });

  viewObj.render = () => {
    const s = store.settings;
    if (s.loading) {
      mount(main, skeletonRows(6));
      mount(aside, skeletonRows(3));
      return;
    }
    if (s.error) {
      mount(main, errorState({ title: "Settings didn't load", message: s.error.message, detail: s.error.detail, onRetry: loadSettings, onDiagnostics: openDiagnostics }));
      return;
    }

    mount(main, h('div.pad', null, 
      h('div.hd', null, 
        h('div', null, h('h1', { id: 'view-title', tabindex: '-1' }, 'Settings'), h('div.sub', null, 'Changes save when you leave a field.')),
        searchBox,
        h('a.btn', { href: api.exportUrl, download: 'kalki_config_backup.json' }, 'Export settings')
      ), 
      h('div.grid-sw', null, 
        h('div.snav', null, 
          ...SECTIONS.map(([id, label]) =>
            h('button.snav-item' + (active === id && !settingsQuery.trim() ? '.s' : ''), {
              type: 'button',
              'aria-current': active === id && !settingsQuery.trim() ? 'page' : null,
              onClick: () => { active = id; settingsQuery = ''; searchBox.value = ''; renderFn(); },
            }, label)
          )
        ), 
        h('div.col.g16', null, 
          settingsQuery.trim() ? searchResults(settingsQuery) : (SECTION_BODY[active] || SECTION_BODY.general)()
        )
      )
    ));

    mount(aside, frag(
      h('h2', null, 'Vault'), 
      h('div.card.col.g8', null, 
        h('div.sm.t2', null, 'Credentials live in a hardware-bound vault. Entries are write-only here.'), 
        h('div.row.g8', null, h('button.btn.pri', { onClick: openVault }, 'Open vault'))
      ), 
      h('div.card.col.g8', null, 
        h('h2', null, 'Backup'), 
        h('div.sm.t2', null, 'Memory, tasks and notes to a single archive.'), 
        h('div.row.g8', { style: { flexWrap: 'wrap' } }, 
          h('button.btn', {
            style: { whiteSpace: 'nowrap', flex: '1 1 auto', justifyContent: 'center' },
            onClick: async () => { const r = await backup.create(); r.ok ? ok(r.data.path ? `Backup written to ${r.data.path}` : 'Backup created') : err(r.message, r.detail); }
          }, 'Create backup'), 
          h('button.btn.gh', {
            style: { whiteSpace: 'nowrap', flex: '0 0 auto', justifyContent: 'center' },
            onClick: async () => {
            const path = await promptDialog({ title: 'Restore a backup', label: 'Full path to the backup archive', confirmLabel: 'Restore' });
            if (!path) return;
            if (!(await confirmDialog({ title: 'Replace local data?', description: 'Current memory, tasks and settings will be overwritten.', confirmLabel: 'Restore' }))) return;
            const r = await backup.restore(path);
            r.ok ? (ok('Restored — reloading'), setTimeout(() => location.reload(), 1200)) : err(r.message, r.detail);
          } }, 'Restore')
        )
      ), 
      h('div.card.col.g8', null, 
        h('h2', null, 'Connections'), 
        h('div.row.sb', null, h('span.sm', null, 'Google'), h('span.chip' + (s.meta?.googleConfigured ? '.ok' : ''), null, s.meta?.googleConfigured ? 'OK' : 'Not set')), 
        h('div.row.sb', null, h('span.sm', null, 'Spotify'), h('span.chip' + (s.meta?.spotifyConfigured ? '.ok' : ''), null, s.meta?.spotifyConfigured ? 'OK' : 'Not set')), 
        h('div.row.sb', null, h('span.sm', null, 'GitHub'), h('span.chip' + (s.values?.GITHUB_TOKEN ? '.ok' : ''), null, s.values?.GITHUB_TOKEN ? 'OK' : 'Not set'))
      )
    ));
  };

  renderFn = viewObj.render;
  return viewObj;
}
