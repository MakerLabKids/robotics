// The parent survey, answered by the robotics Worker (worker/index.js sends /survey* here).
// Answers live in the D1 database bound as mlk_parent_survey (wrangler.jsonc); the tables are made on first use.
// /survey* reaches this code because no static file has that name (no run_worker_first entry needed).
//   GET  /survey              the survey form
//   POST /survey/submit       saves one response (and, separately, an optional early-bird contact)
//   GET  /survey/results      asks for the results password (secret SURVEY_RESULTS_KEY); with ?key= shows everything
//   GET  /survey/results/responses  whole surveys: everyone who gave an answer (?q=&v=), one (?id=),
//                             the ones marked as a test (?show=test) or looking like one (?show=flagged)
//   POST /survey/results/mark marks a response (id) or an early-bird name (email) as a test, or not
//   GET  /survey/results.csv  every response as a spreadsheet, tests too, with a Test column (?key= required)
// Nothing identifying is stored: no IP, no browser details, no cookies, the date only.
// Test: scripts/survey-e2e.sh (a local throwaway database, never the real one).

import { TITLE, INTRO, SECTIONS, ITEMS, CONTACT_LABEL, CONTACT_NOTE } from './survey-questions.js';

const MAX_RESPONSES = 300;   // far above the ~10 expected; stops a script filling the database
const MAX_TEXT = 4000;       // characters per text answer

const SCHEMA = [
  // Answers: no IP, no browser info, no time of day; the date only.
  'CREATE TABLE IF NOT EXISTS responses (id INTEGER PRIMARY KEY AUTOINCREMENT, day TEXT NOT NULL, answers TEXT NOT NULL, test INTEGER NOT NULL DEFAULT 0)',
  // Early-bird contacts (the last question): no date, no row number (WITHOUT ROWID keeps them sorted by
  // email, not by arrival) and no link to responses, so a name cannot be matched to a set of answers.
  'CREATE TABLE IF NOT EXISTS contacts (email TEXT PRIMARY KEY, name TEXT NOT NULL, test INTEGER NOT NULL DEFAULT 0) WITHOUT ROWID',
];
// Columns added after the survey went live; an older table gets them on first use.
// test = 1: marked as a test on the results page, kept but left out of every count.
const ADDED = [['responses', 'test', 'INTEGER NOT NULL DEFAULT 0'], ['contacts', 'test', 'INTEGER NOT NULL DEFAULT 0']];
let schemaReady = false;
async function ensureSchema(env) {
  if (schemaReady) return;
  const db = env.mlk_parent_survey;
  await db.batch(SCHEMA.map((q) => db.prepare(q)));
  for (const [table, col, def] of ADDED) {
    const cols = (await db.prepare(`PRAGMA table_info(${table})`).all()).results.map((c) => c.name);
    if (!cols.includes(col)) await db.prepare(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`).run();
  }
  schemaReady = true;
}

export async function handleSurvey(request, env) {
  const res = await route(request, env);
  // Only the survey form itself may be listed by search engines; results and the rest never.
  const path = new URL(request.url).pathname.replace(/\/+$/, '');
  const out = await secure(res, path === '/survey' && request.method === 'GET' && res.status === 200);
  return compress(out, request);
}

async function route(request, env) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    try {
      if (path === '/survey' && request.method === 'GET') return html(formPage());
      await ensureSchema(env);
      if (path === '/survey/submit' && request.method === 'POST') return await submit(request, env);
      if (path === '/survey/results') return await results(url, env);
      if (path === '/survey/results/responses') return await responsesPage(url, env);
      if (path === '/survey/results/mark' && request.method === 'POST') return await mark(request, env);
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
// Every response is kept whole (one row, every answer), so the pages below can show the tallies and,
// from any count, the full surveys behind it. A response marked as a test stays in the database
// (and in the CSV, with Test = yes) but is left out of every tally, average and count.

// "test test test" anywhere in an answer (any case, any spaces or punctuation between) makes a
// response look like a test: the results page asks whether to mark it. Nothing is marked by itself.
const TEST_RE = /test[\s\W_]*test[\s\W_]*test/i;
function looksLikeTest(values) {
  return values.some((v) => [].concat(v).some((x) => TEST_RE.test(String(x))));
}

function keyOk(key, env) {
  key = typeof key === 'string' ? key : '';
  if (!env.SURVEY_RESULTS_KEY || key.length !== env.SURVEY_RESULTS_KEY.length) return false;
  let diff = 0;
  for (let i = 0; i < key.length; i++) diff |= key.charCodeAt(i) ^ env.SURVEY_RESULTS_KEY.charCodeAt(i);
  return diff === 0;
}

async function loadAll(env) {
  const db = env.mlk_parent_survey;
  const rows = (await db.prepare('SELECT id, day, answers, test FROM responses ORDER BY id').all()).results;
  const contacts = (await db.prepare('SELECT name, email, test FROM contacts ORDER BY email').all()).results;
  return {
    rows: rows.map((r) => {
      const answers = renameOld(JSON.parse(r.answers));
      const test = !!r.test;
      return { id: r.id, day: r.day, answers, test, flagged: !test && looksLikeTest(Object.values(answers)) };
    }),
    contacts: contacts.map((c) => ({ ...c, test: !!c.test, flagged: !c.test && looksLikeTest([c.name, c.email]) })),
  };
}

// An option renamed after answers came in (q.renamed: old text -> new) is counted under its new text.
function renameOld(answers) {
  for (const q of ITEMS) {
    if (!q.renamed || answers[q.id] === undefined) continue;
    const fix = (x) => q.renamed[x] ?? x;
    answers[q.id] = Array.isArray(answers[q.id]) ? [...new Set(answers[q.id].map(fix))] : fix(answers[q.id]);
  }
  return answers;
}

function loginPage(url) {
  const tried = url.searchParams.has('key');
  return html(page('Survey results', `
    ${tried ? '<p class="err">That password is not right.</p>' : ''}
    <form method="get" action="/survey/results" class="login">
      <label>Results password <input type="password" name="key" autofocus></label>
      <button>Show results</button>
    </form>`), tried ? 403 : 200);
}

// Links inside the results pages carry the password in ?key=, as the results page itself does.
function linker(key) {
  const k = encodeURIComponent(key);
  return {
    home: esc(`/survey/results?key=${k}`),
    list: (params = {}) => esc('/survey/results/responses?key=' + k +
      Object.entries(params).map(([a, b]) => `&${a}=${encodeURIComponent(b)}`).join('')),
  };
}

const ANSWER_LABEL = (q, o) => q.type === 'scale' ? o + (o === '1' ? ` (${q.low})` : o === '5' ? ` (${q.high})` : '') : o;
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

async function results(url, env) {
  const key = url.searchParams.get('key');
  if (!keyOk(key, env)) return loginPage(url);
  const { rows, contacts } = await loadAll(env);
  const L = linker(key);
  const counted = rows.filter((r) => !r.test);
  const marked = rows.length - counted.length;
  const flagged = rows.filter((r) => r.flagged).length + contacts.filter((c) => c.flagged).length;

  let body = `<p><b>${counted.length}</b> response${counted.length === 1 ? '' : 's'} counted.
    <a href="${L.list()}">See every response in full</a> ·
    <a href="${esc('/survey/results.csv?key=' + encodeURIComponent(key))}">Download as a spreadsheet (CSV)</a></p>
    <p class="muted">Click any count or answer to see the whole surveys that gave it.</p>`;
  if (flagged) {
    body += `<p class="flag">${plural(flagged, 'entry', 'entries')} ${flagged === 1 ? 'looks' : 'look'} like a test
      (“test test test” in an answer) and ${flagged === 1 ? 'is' : 'are'} still counted.
      <a href="${L.list({ show: 'flagged' })}">Look and mark ${flagged === 1 ? 'it' : 'them'} as a test</a>.</p>`;
  }
  if (marked) {
    body += `<p class="muted">${plural(marked, 'response')} marked as a test ${marked === 1 ? 'is' : 'are'} kept but not counted:
      <a href="${L.list({ show: 'test' })}">see ${marked === 1 ? 'it' : 'them'}</a>.</p>`;
  }

  for (const s of SECTIONS) {
    body += `<h2>${esc(s.title)}</h2>`;
    for (const q of s.items) {
      body += `<div class="q${q.sub ? ' sub' : ''}"><p class="label">${q.n ? q.n + '. ' : ''}${esc(q.label)}</p>`;
      const answered = counted.filter((r) => r.answers[q.id] !== undefined);
      if (q.type === 'one' || q.type === 'many' || q.type === 'scale') {
        const opts = q.type === 'scale' ? ['1', '2', '3', '4', '5'] : q.options;
        const counts = Object.fromEntries(opts.map((o) => [o, 0]));
        for (const r of answered) for (const x of [].concat(r.answers[q.id])) counts[x] = (counts[x] || 0) + 1;
        const max = Math.max(1, ...Object.values(counts));
        body += '<table class="tally">';
        for (const o of opts) {
          const href = L.list({ q: q.id, v: o });
          body += `<tr><td><a href="${href}">${esc(ANSWER_LABEL(q, o))}</a></td><td class="n"><a href="${href}">${counts[o]}</a></td>
            <td class="bar"><span class="w${5 * Math.round((20 * counts[o]) / max)}"></span></td></tr>`;
        }
        body += '</table>';
        if (q.type === 'scale' && answered.length) {
          const avg = answered.reduce((a, r) => a + Number(r.answers[q.id]), 0) / answered.length;
          body += `<p class="muted">Average ${avg.toFixed(1)} of 5 from ${answered.length} answer${answered.length === 1 ? '' : 's'}.</p>`;
        }
        const others = counted.filter((r) => r.answers[q.id + '_other']);
        if (others.length) body += '<p class="muted">Other:</p>' + textList(others, q.id + '_other', L);
      } else {
        body += answered.length ? textList(answered, q.id, L) : '<p class="muted">No answers yet.</p>';
      }
      body += '</div>';
    }
  }

  const real = contacts.filter((c) => !c.test);
  const fake = contacts.filter((c) => c.test);
  const back = `/survey/results?key=${encodeURIComponent(key)}#early`;
  body += `<h2 id="early">Early-bird list (${real.length})</h2>
    <p class="muted">Kept apart from the answers above, sorted by email; there is no way to tell which response is whose.</p>`;
  body += real.length
    ? '<table class="tally">' + real.map((c) => `<tr${c.flagged ? ' class="flagged"' : ''}><td>${esc(c.name)}</td><td>${esc(c.email)}</td>
        <td class="act">${c.flagged ? '<span class="badge flagb">Looks like a test</span> ' : ''}${markForm(key, { email: c.email }, true, back)}</td></tr>`).join('') + '</table>'
    : '<p class="muted">Nobody yet.</p>';
  if (fake.length) {
    body += `<p class="muted">Marked as a test, kept but not on the list (${fake.length}):</p><table class="tally test">` +
      fake.map((c) => `<tr><td>${esc(c.name)}</td><td>${esc(c.email)}</td><td class="act">${markForm(key, { email: c.email }, false, back)}</td></tr>`).join('') + '</table>';
  }
  return html(page('Survey results', body, true));
}

// Written answers, each with a link to the whole survey it came from.
function textList(rows, field, L) {
  return '<ul>' + rows.map((r) => `<li>${esc(r.answers[field])} <a class="see" href="${L.list({ id: r.id })}">#${r.id}</a></li>`).join('') + '</ul>';
}

function markForm(key, target, toTest, back) {
  const [name, value] = Object.entries(target)[0];
  return `<form method="post" action="/survey/results/mark" class="mark">
    <input type="hidden" name="key" value="${esc(key)}"><input type="hidden" name="${name}" value="${esc(value)}">
    <input type="hidden" name="test" value="${toTest ? 1 : 0}"><input type="hidden" name="back" value="${esc(back)}">
    <button class="${toTest ? 'small' : 'small plain'}">${toTest ? 'Mark as test' : 'Not a test'}</button></form>`;
}

// /survey/results/responses: whole surveys, filtered by ?q=&v= (gave that answer), ?id=, or ?show=test|flagged.
async function responsesPage(url, env) {
  const key = url.searchParams.get('key');
  if (!keyOk(key, env)) return loginPage(url);
  const { rows, contacts } = await loadAll(env);
  const L = linker(key);
  const p = url.searchParams;
  const q = ITEMS.find((i) => i.id === p.get('q'));
  const v = p.get('v');
  const id = Number(p.get('id'));
  const show = p.get('show');

  let pick = rows, what = 'Every response';
  if (q && v !== null) {
    pick = rows.filter((r) => [].concat(r.answers[q.id] ?? []).includes(v));
    what = `Every response that answered “${esc(ANSWER_LABEL(q, v))}” to ${q.n ? q.n + '. ' : ''}${esc(q.label)}`;
  } else if (id) {
    pick = rows.filter((r) => r.id === id);
    what = `Response #${id}`;
  } else if (show === 'test') {
    pick = rows.filter((r) => r.test);
    what = 'Responses marked as a test';
  } else if (show === 'flagged') {
    pick = rows.filter((r) => r.flagged);
    what = 'Responses that look like a test but are still counted';
  }
  const here = url.pathname + url.search;
  const live = pick.filter((r) => !r.test);
  const tests = pick.filter((r) => r.test);

  let body = `<p><a href="${L.home}">← Back to the results</a></p><p class="what">${what}</p>`;
  if (show === 'test') {
    body += tests.length ? tests.map((r) => card(r, key, here, q, L)).join('') : '<p class="muted">None.</p>';
  } else {
    body += `<p class="muted">${plural(live.length, 'response')} counted${tests.length ? `, ${tests.length} marked as a test (further down)` : ''}.</p>`;
    body += live.map((r) => card(r, key, here, q, L)).join('');
    if (tests.length) body += '<h2>Marked as a test (kept, not counted)</h2>' + tests.map((r) => card(r, key, here, q, L)).join('');
  }
  if (show === 'flagged') {
    const fc = contacts.filter((c) => c.flagged);
    if (fc.length) {
      body += '<h2>Early-bird names that look like a test</h2><table class="tally">' +
        fc.map((c) => `<tr class="flagged"><td>${esc(c.name)}</td><td>${esc(c.email)}</td><td class="act">${markForm(key, { email: c.email }, true, here)}</td></tr>`).join('') + '</table>';
    }
  }
  return html(page('Survey responses', body, true));
}

// One whole survey: every question it answered (a click on a choice lists everyone who chose it), then
// the numbers of the ones it skipped.
function card(r, key, back, hl, L) {
  const badge = r.test ? '<span class="badge testb">TEST: not counted</span>'
    : r.flagged ? '<span class="badge flagb">Looks like a test</span>' : '';
  let rowsHtml = '';
  const skipped = [];
  for (const q of ITEMS) {
    const a = r.answers[q.id];
    const name = (q.n ? q.n + '. ' : '') + q.label;
    if (a === undefined) { if (q.n) skipped.push(q.n); continue; }
    let shown;
    if (q.type === 'one' || q.type === 'many' || q.type === 'scale') {
      shown = [].concat(a).map((x) => `<a href="${L.list({ q: q.id, v: x })}">${esc(ANSWER_LABEL(q, x))}</a>` +
        (x === 'Other:' && r.answers[q.id + '_other'] ? ' ' + esc(r.answers[q.id + '_other']) : '')).join('<br>');
    } else {
      shown = `<span class="text">${esc(a)}</span>`;
    }
    rowsHtml += `<tr${hl && hl.id === q.id ? ' class="hl"' : ''}><th>${esc(name)}</th><td>${shown}</td></tr>`;
  }
  return `<div class="resp${r.test ? ' test' : r.flagged ? ' flagged' : ''}" id="r${r.id}">
    <div class="head"><b>Response #${r.id}</b> <span class="muted">${esc(r.day)}</span> ${badge}
      ${markForm(key, { id: r.id }, !r.test, back + '#r' + r.id)}</div>
    <table class="answers">${rowsHtml}</table>
    ${skipped.length ? `<p class="muted">Not answered: ${skipped.join(', ')}.</p>` : ''}</div>`;
}

// POST /survey/results/mark: key, id (a response) or email (an early-bird name), test 1 or 0, back.
async function mark(request, env) {
  const form = await request.formData().catch(() => new FormData());
  if (!keyOk(form.get('key'), env)) return new Response('Wrong or missing key', { status: 403 });
  const test = form.get('test') === '1' ? 1 : 0;
  const db = env.mlk_parent_survey;
  if (form.get('id')) {
    const id = Number(form.get('id'));
    if (!Number.isInteger(id)) return new Response('Bad id', { status: 400 });
    await db.prepare('UPDATE responses SET test = ? WHERE id = ?').bind(test, id).run();
  } else if (form.get('email')) {
    await db.prepare('UPDATE contacts SET test = ? WHERE email = ?').bind(test, String(form.get('email'))).run();
  } else {
    return new Response('Nothing to mark', { status: 400 });
  }
  let back = String(form.get('back') || '');
  if (!back.startsWith('/survey/results')) back = '/survey/results?key=' + encodeURIComponent(form.get('key'));
  return new Response(null, { status: 303, headers: { location: back, 'cache-control': 'no-store, no-transform' } });
}

// The spreadsheet has every response, tests too: the Test column says which ones the results page leaves out.
async function resultsCsv(url, env) {
  if (!keyOk(url.searchParams.get('key'), env)) return new Response('Wrong or missing key', { status: 403 });
  const { rows } = await loadAll(env);
  const cols = [];
  for (const q of ITEMS) {
    cols.push({ id: q.id, head: (q.n ? q.n + '. ' : '') + q.label });
    if ((q.options || []).includes('Other:')) cols.push({ id: q.id + '_other', head: (q.n || '') + '. Other' });
  }
  const cell = (v) => {
    let t = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(t)) t = "'" + t;   // a parent's answer is never a formula in Excel or Sheets
    return `"${t.replace(/"/g, '""')}"`;
  };
  const lines = [['Response', 'Date', 'Test (not counted)', 'Looks like a test', ...cols.map((c) => c.head)].map(cell).join(',')];
  for (const r of rows) {
    lines.push([r.id, r.day, r.test ? 'yes' : '', r.flagged ? 'yes' : '',
      ...cols.map((c) => [].concat(r.answers[c.id] ?? []).join('; '))].map(cell).join(','));
  }
  return new Response('﻿' + lines.join('\r\n') + '\r\n', {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': 'attachment; filename="parent-survey-responses.csv"',
      'cache-control': 'no-store, no-transform',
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
    <fieldset class="q"><legend>${esc(CONTACT_LABEL)}</legend>
      <p class="muted">${esc(CONTACT_NOTE)}</p>
      <label class="text">Parent name <input type="text" name="contact_name" maxlength="200" autocomplete="name"></label>
      <label class="text">Email <input type="email" name="contact_email" maxlength="200" autocomplete="email"></label>
    </fieldset>
    <button type="submit" class="send">Submit survey</button>
  </form>`;
  return page(TITLE, body, false, true);
}

function field(q) {
  const legend = `<legend id="${q.id}-label">${q.n ? q.n + '. ' : ''}${esc(q.label)}</legend>`;
  let inner = '';
  if (q.type === 'one' || q.type === 'many') {
    const kind = q.type === 'one' ? 'radio' : 'checkbox';
    inner = q.options.map((o) => o === 'Other:'
      ? `<label class="opt"><input type="${kind}" name="${q.id}" value="Other:"><span class="t">Other:
           <input type="text" name="${q.id}_other" maxlength="300" class="other" aria-label="Other"></span></label>`
      : `<label class="opt"><input type="${kind}" name="${q.id}" value="${esc(o)}"><span class="t">${esc(o)}</span></label>`).join('');
  } else if (q.type === 'scale') {
    inner = `<div class="scale"><span class="end">1 · ${esc(q.low)}</span><div class="dots">` +
      [1, 2, 3, 4, 5].map((n) => `<label><input type="radio" name="${q.id}" value="${n}"><span>${n}</span></label>`).join('') +
      `</div><span class="end">5 · ${esc(q.high)}</span></div>`;
  } else if (q.type === 'short') {
    inner = `<input type="text" name="${q.id}" maxlength="300" class="short" aria-labelledby="${q.id}-label">`;
  } else {
    inner = `<textarea name="${q.id}" rows="4" maxlength="${MAX_TEXT}" aria-labelledby="${q.id}-label"></textarea>`;
  }
  return `<fieldset class="q${q.sub ? ' sub' : ''}">${legend}${inner}</fieldset>`;
}

function thanksPage() {
  return page('Thank you!', `<p>Your answers are saved. Thank you for helping us plan Spring and Summer 2027!</p>
    <p class="muted">You can close this page.</p>`);
}

const DESCRIPTION = 'A 3-minute anonymous survey for Maker Lab Kids after-school robotics parents: ' +
  'tell us how the fall semester went and help plan Spring and Summer 2027 camps.';

function page(title, body, wide = false, index = false) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${index ? '' : '<meta name="robots" content="noindex">\n'}<meta name="description" content="${esc(DESCRIPTION)}">
<title>${esc(title)}</title>
<style>${css(wide)}</style></head><body><main><header class="brand"><img src="/img/mlk-lockup-340.webp"
  srcset="/img/mlk-lockup-340.webp 340w, /img/mlk-lockup-680.webp 680w" sizes="(max-width: 376px) calc(100vw - 36px), 340px"
  width="340" height="112" alt="Maker Lab Kids"></header><h1>${esc(title)}</h1>${body}</main></body></html>`;
}

// The page's whole style sheet; its SHA-256 is in the Content-Security-Policy, so no other style runs.
function css(wide) {
  return `
  :root { --ink:#1d2433; --muted:#5d6678; --line:#d9dde5; --accent:#e8731a; --btn:#b84e0a; --bg:#f6f7f9; }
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
  label.opt { display:flex; gap:10px; align-items:flex-start; padding:7px 0; cursor:pointer; }
  label.opt .t { flex:1; min-width:0; }
  label.opt input[type=radio], label.opt input[type=checkbox] { width:20px; height:20px; margin:2px 0 0; flex:none; accent-color:var(--accent); }
  input.other { min-width:160px; max-width:100%; }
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
  .dots input:checked + span { background:var(--btn); border-color:var(--btn); color:#fff; }
  .dots input:focus-visible + span { outline:3px solid #9ec5ff; }
  button { font:inherit; font-weight:600; padding:12px 22px; border:0; border-radius:10px; background:var(--btn); color:#fff; cursor:pointer; }
  button.send { width:100%; font-size:1.1rem; margin-top:20px; }
  .hp { position:absolute; left:-9999px; }
  .login { display:flex; gap:10px; align-items:flex-end; flex-wrap:wrap; }
  table.tally { border-collapse:collapse; width:100%; }
  table.tally td { padding:5px 8px; border-top:1px solid var(--line); vertical-align:top; }
  table.tally td.n { width:3em; text-align:right; font-weight:600; }
  table.tally td.bar { width:30%; }
  table.tally td.bar span { display:block; height:12px; border-radius:6px; background:var(--accent); min-width:2px; }
${Array.from({ length: 21 }, (_, i) => `  td.bar span.w${5 * i} { width:${5 * i}%; }`).join('\n')}
  table.tally a { color:inherit; }
  table.tally td.n a { display:block; }
  table.tally td.act { text-align:right; white-space:nowrap; }
  table.tally tr.flagged td, .resp.flagged { background:#fff4e5; }
  table.tally.test td { color:var(--muted); }
  a.see { color:var(--muted); font-size:.85rem; white-space:nowrap; }
  .flag { background:#fff4e5; border:1px solid #f0b46c; border-radius:10px; padding:10px 14px; }
  .what { font-weight:600; font-size:1.05rem; }
  form.mark { display:inline; margin:0; }
  button.small { padding:5px 12px; font-size:.88rem; border-radius:8px; }
  button.plain { background:#fff; color:var(--ink); border:1px solid var(--line); }
  .badge { display:inline-block; font-size:.8rem; font-weight:700; padding:2px 8px; border-radius:6px; }
  .badge.flagb { background:#f0b46c; color:#3d2400; }
  .badge.testb { background:#5d6678; color:#fff; }
  .resp { border:1px solid var(--line); border-radius:10px; background:#fff; padding:12px 16px; margin:0 0 16px; }
  .resp.test { background:#eef0f3; }
  .resp .head { display:flex; flex-wrap:wrap; gap:8px 12px; align-items:center; margin-bottom:8px; }
  .resp .head form.mark { margin-left:auto; }
  table.answers { border-collapse:collapse; width:100%; }
  table.answers th, table.answers td { text-align:left; vertical-align:top; padding:6px 8px; border-top:1px solid var(--line); }
  table.answers th { font-weight:500; color:var(--muted); width:45%; font-size:.92rem; }
  table.answers td { font-weight:600; }
  table.answers td a { color:inherit; }
  table.answers td .text { font-weight:400; white-space:pre-wrap; }
  table.answers tr.hl { background:#fdebd9; }
  ul { margin:6px 0; padding-left:20px; } li { margin:4px 0; white-space:pre-wrap; }
`;
}

// Security headers. The site's static files get theirs from _headers, but Cloudflare does not add those
// to what a Worker answers, so the survey sets its own, stricter ones: no script at all, only the two
// style sheets above (by hash), images from this site, forms posting back here, never framed, and no
// referrer (the results password is in the address).
let styleSrc = null;
async function styleHashes() {
  if (!styleSrc) {
    const hash = async (t) => btoa(String.fromCharCode(...new Uint8Array(
      await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))));
    styleSrc = (await Promise.all([css(false), css(true)].map(hash))).map((h) => `'sha256-${h}'`).join(' ');
  }
  return styleSrc;
}

async function secure(res, indexable = false) {
  const h = new Headers(res.headers);
  h.set('Content-Security-Policy', `default-src 'none'; img-src 'self'; connect-src 'self'; style-src ${await styleHashes()}; ` +
    "form-action 'self'; base-uri 'none'; frame-ancestors 'none'");
  h.set('X-Frame-Options', 'DENY');
  h.set('Referrer-Policy', 'no-referrer');
  h.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), interest-cohort=()');
  h.set('X-Content-Type-Options', 'nosniff');
  h.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  h.set('Cross-Origin-Opener-Policy', 'same-origin');
  if (indexable) h.delete('X-Robots-Tag'); else h.set('X-Robots-Tag', 'noindex, nofollow');
  if (!h.has('cache-control')) h.set('cache-control', 'no-store, no-transform');
  return new Response(res.body, { status: res.status, headers: h });
}

// no-transform (above) also stops Cloudflare compressing, so the survey asks the Workers runtime to:
// a Content-Encoding header on a plain body makes the runtime gzip it (and serve it plain to a
// client that cannot take gzip). Text answers only.
function compress(res, request) {
  if (!res.body || !/^text\//.test(res.headers.get('content-type') || '')) return res;
  const h = new Headers(res.headers);
  h.set('content-encoding', 'gzip');
  h.delete('content-length');
  return new Response(res.body, { status: res.status, headers: h });
}

function html(s, status = 200) {
  return new Response(s, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store, no-transform' } });
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
