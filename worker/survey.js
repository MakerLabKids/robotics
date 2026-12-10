// The parent survey, answered by the robotics Worker (worker/index.js sends /survey* here).
// Answers live in the D1 database bound as mlk_parent_survey (wrangler.jsonc); the tables are made on first use.
// /survey* reaches this code because no static file has that name (no run_worker_first entry needed).
//   GET  /survey              the survey form
//   POST /survey/submit       saves one response (and, separately, an optional early-bird contact)
//   GET  /survey/results      asks for the results password (secret SURVEY_RESULTS_KEY); with ?key= shows everything
//   GET  /survey/results.csv  the same answers as a spreadsheet (?key= required)
// Nothing identifying is stored: no IP, no browser details, no cookies, the date only.

import { TITLE, INTRO, SECTIONS, ITEMS, CONTACT_LABEL, CONTACT_NOTE } from './survey-questions.js';

const MAX_RESPONSES = 300;   // far above the ~10 expected; stops a script filling the database
const MAX_TEXT = 4000;       // characters per text answer

const SCHEMA = [
  // Answers: no IP, no browser info, no time of day; the date only.
  'CREATE TABLE IF NOT EXISTS responses (id INTEGER PRIMARY KEY AUTOINCREMENT, day TEXT NOT NULL, answers TEXT NOT NULL)',
  // Early-bird contacts (question 18): no date, no row number (WITHOUT ROWID keeps them sorted by
  // email, not by arrival) and no link to responses, so a name cannot be matched to a set of answers.
  'CREATE TABLE IF NOT EXISTS contacts (email TEXT PRIMARY KEY, name TEXT NOT NULL) WITHOUT ROWID',
];
let schemaReady = false;
async function ensureSchema(env) {
  if (schemaReady) return;
  await env.mlk_parent_survey.batch(SCHEMA.map((q) => env.mlk_parent_survey.prepare(q)));
  schemaReady = true;
}

export async function handleSurvey(request, env) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    try {
      if (path === '/survey' && request.method === 'GET') return html(formPage());
      await ensureSchema(env);
      if (path === '/survey/submit' && request.method === 'POST') return await submit(request, env);
      if (path === '/survey/results') return await results(url, env);
      if (path === '/survey/results.csv') return await resultsCsv(url, env);
      return new Response('Not found', { status: 404 });
    } catch (err) {
      console.error(err);
      return html(page('Something went wrong',
        '<p>Sorry, your answers were not saved. Please go back and press Submit again.</p>'), 500);
    }
}

// ---------- saving ----------

async function submit(request, env) {
  const form = await request.formData().catch(() => new FormData());
  if (form.get('website')) return html(thanksPage());  // hidden field only bots fill in

  const answers = {};
  for (const q of ITEMS) {
    if (q.type === 'many') {
      const picked = form.getAll(q.id).filter((v) => q.options.includes(v));
      if (picked.length) answers[q.id] = picked;
    } else if (q.type === 'one') {
      const v = form.get(q.id);
      if (q.options.includes(v)) answers[q.id] = v;
    } else if (q.type === 'scale') {
      const v = form.get(q.id);
      if (['1', '2', '3', '4', '5'].includes(v)) answers[q.id] = v;
    } else {
      const v = clean(form.get(q.id));
      if (v) answers[q.id] = v;
    }
    for (const opt of q.options || []) {
      if (opt === 'Other:') {
        const v = clean(form.get(q.id + '_other'));
        if (v) answers[q.id + '_other'] = v;
      }
    }
  }

  const name = clean(form.get('contact_name'), 200);
  const email = clean(form.get('contact_email'), 200).toLowerCase();

  if (!Object.keys(answers).length && !email) {
    return html(page('Nothing to send', '<p>The form was empty. Please go back and answer at least one question.</p>'), 400);
  }

  const { n } = await env.mlk_parent_survey.prepare('SELECT COUNT(*) AS n FROM responses').first();
  if (n >= MAX_RESPONSES) return html(page('Survey closed', '<p>This survey is no longer taking responses. Thank you!</p>'), 403);

  const day = new Date().toISOString().slice(0, 10);
  const stmts = [];
  if (Object.keys(answers).length) {
    stmts.push(env.mlk_parent_survey.prepare('INSERT INTO responses (day, answers) VALUES (?, ?)').bind(day, JSON.stringify(answers)));
  }
  if (email && email.includes('@')) {
    stmts.push(env.mlk_parent_survey.prepare('INSERT INTO contacts (email, name) VALUES (?, ?) ON CONFLICT(email) DO UPDATE SET name = excluded.name')
      .bind(email, name || '(no name given)'));
  }
  if (stmts.length) await env.mlk_parent_survey.batch(stmts);
  return html(thanksPage());
}

function clean(v, max = MAX_TEXT) {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

// ---------- results ----------

function keyOk(url, env) {
  const key = url.searchParams.get('key') || '';
  if (!env.SURVEY_RESULTS_KEY || key.length !== env.SURVEY_RESULTS_KEY.length) return false;
  let diff = 0;
  for (let i = 0; i < key.length; i++) diff |= key.charCodeAt(i) ^ env.SURVEY_RESULTS_KEY.charCodeAt(i);
  return diff === 0;
}

async function loadAll(env) {
  const rows = (await env.mlk_parent_survey.prepare('SELECT id, day, answers FROM responses ORDER BY id').all()).results;
  const contacts = (await env.mlk_parent_survey.prepare('SELECT name, email FROM contacts ORDER BY email').all()).results;
  return { rows: rows.map((r) => ({ ...r, answers: JSON.parse(r.answers) })), contacts };
}

async function results(url, env) {
  if (!keyOk(url, env)) {
    const tried = url.searchParams.has('key');
    return html(page('Survey results', `
      ${tried ? '<p class="err">That password is not right.</p>' : ''}
      <form method="get" action="/survey/results" class="login">
        <label>Results password <input type="password" name="key" autofocus></label>
        <button>Show results</button>
      </form>`), tried ? 403 : 200);
  }
  const { rows, contacts } = await loadAll(env);
  const key = encodeURIComponent(url.searchParams.get('key'));
  let body = `<p><b>${rows.length}</b> response${rows.length === 1 ? '' : 's'}.
    <a href="/survey/results.csv?key=${key}">Download as a spreadsheet (CSV)</a></p>`;

  for (const s of SECTIONS) {
    body += `<h2>${esc(s.title)}</h2>`;
    for (const q of s.items) {
      body += `<div class="q${q.sub ? ' sub' : ''}"><p class="label">${q.n ? q.n + '. ' : ''}${esc(q.label)}</p>`;
      const vals = rows.map((r) => r.answers[q.id]).filter((v) => v !== undefined);
      if (q.type === 'one' || q.type === 'many' || q.type === 'scale') {
        const opts = q.type === 'scale' ? ['1', '2', '3', '4', '5'] : q.options;
        const counts = Object.fromEntries(opts.map((o) => [o, 0]));
        for (const v of vals) for (const x of [].concat(v)) counts[x] = (counts[x] || 0) + 1;
        const max = Math.max(1, ...Object.values(counts));
        body += '<table class="tally">';
        for (const o of opts) {
          const lab = q.type === 'scale' ? o + (o === '1' ? ` (${q.low})` : o === '5' ? ` (${q.high})` : '') : o;
          body += `<tr><td>${esc(lab)}</td><td class="n">${counts[o]}</td>
            <td class="bar"><span style="width:${(100 * counts[o]) / max}%"></span></td></tr>`;
        }
        body += '</table>';
        if (q.type === 'scale' && vals.length) {
          const avg = vals.reduce((a, v) => a + Number(v), 0) / vals.length;
          body += `<p class="muted">Average ${avg.toFixed(1)} of 5 from ${vals.length} answer${vals.length === 1 ? '' : 's'}.</p>`;
        }
        const others = rows.map((r) => r.answers[q.id + '_other']).filter(Boolean);
        if (others.length) body += '<p class="muted">Other:</p><ul>' + others.map((t) => `<li>${esc(t)}</li>`).join('') + '</ul>';
      } else {
        body += vals.length ? '<ul>' + vals.map((t) => `<li>${esc(t)}</li>`).join('') + '</ul>' : '<p class="muted">No answers yet.</p>';
      }
      body += '</div>';
    }
  }
  body += `<h2>18. Early-bird list (${contacts.length})</h2>
    <p class="muted">Kept apart from the answers above, sorted by email; there is no way to tell which response is whose.</p>`;
  body += contacts.length
    ? '<table class="tally">' + contacts.map((c) => `<tr><td>${esc(c.name)}</td><td>${esc(c.email)}</td></tr>`).join('') + '</table>'
    : '<p class="muted">Nobody yet.</p>';
  return html(page('Survey results', body, true));
}

async function resultsCsv(url, env) {
  if (!keyOk(url, env)) return new Response('Wrong or missing key', { status: 403 });
  const { rows } = await loadAll(env);
  const cols = [];
  for (const q of ITEMS) {
    cols.push({ id: q.id, head: (q.n ? q.n + '. ' : '') + q.label });
    if ((q.options || []).includes('Other:')) cols.push({ id: q.id + '_other', head: (q.n || '') + '. Other' });
  }
  const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [['Response', 'Date', ...cols.map((c) => c.head)].map(cell).join(',')];
  rows.forEach((r, i) => {
    lines.push([i + 1, r.day, ...cols.map((c) => [].concat(r.answers[c.id] ?? []).join('; '))].map(cell).join(','));
  });
  return new Response('﻿' + lines.join('\r\n') + '\r\n', {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': 'attachment; filename="parent-survey-responses.csv"',
      'cache-control': 'no-store',
    },
  });
}

// ---------- pages ----------

function formPage() {
  let body = `<p class="intro">${esc(INTRO)}</p>
    <p class="muted">Anonymous: we don't record your name, email, or device with your answers. Every question is optional.</p>
    <form method="post" action="/survey/submit">
      <input type="text" name="website" tabindex="-1" autocomplete="off" class="hp" aria-hidden="true">`;
  for (const s of SECTIONS) {
    body += `<h2>${esc(s.title)}</h2>`;
    for (const q of s.items) body += field(q);
  }
  body += `<h2>Stay in the loop</h2>
    <fieldset class="q"><legend>18. ${esc(CONTACT_LABEL)}</legend>
      <p class="muted">${esc(CONTACT_NOTE)}</p>
      <label class="text">Parent name <input type="text" name="contact_name" maxlength="200" autocomplete="name"></label>
      <label class="text">Email <input type="email" name="contact_email" maxlength="200" autocomplete="email"></label>
    </fieldset>
    <button type="submit" class="send">Submit survey</button>
  </form>`;
  return page(TITLE, body);
}

function field(q) {
  const legend = `<legend>${q.n ? q.n + '. ' : ''}${esc(q.label)}</legend>`;
  let inner = '';
  if (q.type === 'one' || q.type === 'many') {
    const kind = q.type === 'one' ? 'radio' : 'checkbox';
    inner = q.options.map((o) => o === 'Other:'
      ? `<label class="opt"><input type="${kind}" name="${q.id}" value="Other:"> Other:
           <input type="text" name="${q.id}_other" maxlength="300" class="other" aria-label="Other"></label>`
      : `<label class="opt"><input type="${kind}" name="${q.id}" value="${esc(o)}"> ${esc(o)}</label>`).join('');
  } else if (q.type === 'scale') {
    inner = `<div class="scale"><span class="end">1 · ${esc(q.low)}</span><div class="dots">` +
      [1, 2, 3, 4, 5].map((n) => `<label><input type="radio" name="${q.id}" value="${n}"><span>${n}</span></label>`).join('') +
      `</div><span class="end">5 · ${esc(q.high)}</span></div>`;
  } else if (q.type === 'short') {
    inner = `<input type="text" name="${q.id}" maxlength="300" class="short">`;
  } else {
    inner = `<textarea name="${q.id}" rows="4" maxlength="${MAX_TEXT}"></textarea>`;
  }
  return `<fieldset class="q${q.sub ? ' sub' : ''}">${legend}${inner}</fieldset>`;
}

function thanksPage() {
  return page('Thank you!', `<p>Your answers are saved. Thank you for helping us plan Spring and Summer 2027!</p>
    <p class="muted">You can close this page.</p>`);
}

function page(title, body, wide = false) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${esc(title)}</title>
<style>
  :root { --ink:#1d2433; --muted:#5d6678; --line:#d9dde5; --accent:#e8731a; --bg:#f6f7f9; }
  * { box-sizing: border-box; }
  body { margin:0; font:16px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; color:var(--ink); background:var(--bg); }
  main { max-width:${wide ? 900 : 680}px; margin:0 auto; padding:24px 18px 60px; }
  .brand { text-align:center; margin:4px 0 22px; }
  .brand img { width:100%; max-width:340px; height:auto; }
  h1 { font-size:1.5rem; line-height:1.25; margin:0 0 12px; }
  h2 { font-size:1.1rem; margin:36px 0 12px; padding-bottom:6px; border-bottom:2px solid var(--accent); }
  .intro { font-size:1.05rem; }
  .muted { color:var(--muted); font-size:.92rem; }
  .err { color:#b3261e; font-weight:600; }
  fieldset.q, div.q { border:1px solid var(--line); border-radius:10px; background:#fff; padding:14px 16px; margin:0 0 14px; }
  .sub { margin-left:22px !important; border-style:dashed !important; }
  legend, .label { font-weight:600; padding:0; margin-bottom:8px; }
  legend { float:left; width:100%; }
  legend + * { clear:both; }
  label.opt { display:flex; gap:10px; align-items:flex-start; padding:7px 0; cursor:pointer; flex-wrap:wrap; }
  label.opt input[type=radio], label.opt input[type=checkbox] { width:20px; height:20px; margin:2px 0 0; flex:none; accent-color:var(--accent); }
  input.other { flex:1; min-width:160px; }
  label.text { display:block; margin:8px 0; }
  input[type=text], input[type=email], input[type=password], textarea {
    display:block; width:100%; font:inherit; padding:9px 10px; border:1px solid var(--line); border-radius:8px; margin-top:4px; }
  input.other { display:inline-block; width:auto; margin:0; padding:5px 8px; }
  .scale { display:flex; flex-wrap:wrap; align-items:center; gap:8px 12px; }
  .scale .end { color:var(--muted); font-size:.88rem; }
  .dots { display:flex; gap:8px; }
  .dots label { cursor:pointer; }
  .dots input { position:absolute; opacity:0; }
  .dots span { display:grid; place-items:center; width:44px; height:44px; border:2px solid var(--line); border-radius:50%; font-weight:600; background:#fff; }
  .dots input:checked + span { background:var(--accent); border-color:var(--accent); color:#fff; }
  .dots input:focus-visible + span { outline:3px solid #9ec5ff; }
  button { font:inherit; font-weight:600; padding:12px 22px; border:0; border-radius:10px; background:var(--accent); color:#fff; cursor:pointer; }
  button.send { width:100%; font-size:1.1rem; margin-top:20px; }
  .hp { position:absolute; left:-9999px; }
  .login { display:flex; gap:10px; align-items:flex-end; flex-wrap:wrap; }
  table.tally { border-collapse:collapse; width:100%; }
  table.tally td { padding:5px 8px; border-top:1px solid var(--line); vertical-align:top; }
  table.tally td.n { width:3em; text-align:right; font-weight:600; }
  table.tally td.bar { width:30%; }
  table.tally td.bar span { display:block; height:12px; border-radius:6px; background:var(--accent); min-width:2px; }
  ul { margin:6px 0; padding-left:20px; } li { margin:4px 0; white-space:pre-wrap; }
</style></head><body><main><header class="brand"><img src="/img/mlk-lockup.webp" width="720" height="238" alt="Maker Lab Kids"></header><h1>${esc(title)}</h1>${body}</main></body></html>`;
}

function html(s, status = 200) {
  return new Response(s, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
