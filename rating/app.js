{
  const E = window.Engine, M = window.MODEL, P = window.PEERS, $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const KEY = 'anchor-portfolio-v1', FX = { USD: 1, EUR: 1.15, GBP: 1.32, CHF: 1.24, JPY: 0.0065, CNY: 0.14, Other: 1 };
  const ROWS = [
    ['Earnings'], ['rev', 'Revenue'], ['ebitda', 'EBITDA'], ['da', 'Depreciation and amortisation'],
    ['Debt and cash'], ['debt', 'Total debt, including leases'], ['leaseLT', 'Of which leases'], ['leaseCost', 'Yearly lease cost, if known'], ['cash', 'Cash and liquid investments'],
    ['Cash flow'], ['cfo', 'Operating cash flow'], ['capex', 'Capital expenditure'], ['int', 'Interest paid'], ['tax', 'Tax paid'],
    ['Balance sheet'], ['assets', 'Total assets'], ['rec', 'Receivables'], ['inv', 'Inventory'], ['pay', 'Payables']
  ];
  const KEYS = ROWS.filter(r => r[1]).map(r => r[0]), NAME = Object.fromEntries(ROWS.filter(r => r[1]));
  const NEED = ['rev', 'ebitda', 'da', 'debt', 'cash', 'cfo', 'capex', 'int', 'assets'];
  const RK = ['own', 'sp', 'mdy', 'fitch'];

  // ---------- state ----------
  let S = { list: [], sel: 0 }, showAll = false, R = [];
  const num = v => { // accepts 1,234.5 and (123); blank gives null, anything else NaN
    let t = String(v ?? '').trim().replace(/[\s,’']/g, ''); if (!t) return null;
    if (/^\(.*\)$/.test(t)) t = '-' + t.slice(1, -1);
    const n = Number(t); return Number.isFinite(n) ? n : NaN;
  };
  const period = (label, v = {}) => { const o = { label }; KEYS.forEach(k => { o[k] = v[k] == null ? '' : String(v[k]); }); return o; };
  const borrower = o => ({ name: '', cur: 'USD', fx: '1', own: '', sp: '', mdy: '', fitch: '', inds: [['industrial', '100']], geo: [['us', '100']], periods: [period('Latest')], ...o });
  const sample = () => window.SAMPLE.map(s => borrower({
    name: s.name, sp: s.r[0], mdy: s.r[1], fitch: s.r[2], inds: [[s.sector, '100']],
    periods: s.periods.map(p => period(p.label, { ...p, ebitda: p.ebit + p.da }))
  }));
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* storage may be blocked */ } };

  // ---------- calculation ----------
  const toObj = rows => { const o = {}; rows.forEach(([k, v]) => { const n = num(v); if (n > 0) o[k] = (o[k] || 0) + n; }); return o; };
  function company(b, i) {
    const p = b.periods[i], c = { inds: toObj(b.inds), geo: toObj(b.geo), fx: num(b.fx) || 1 };
    KEYS.forEach(k => { c[k] = num(p[k]); });
    c.leaseCur = 0; if (c.leaseCost == null && c.leaseLT) c.leaseCost = c.leaseLT * 0.2; // typical five-year lease book
    c.ebit = (c.ebitda || 0) - (c.da || 0);
    c.revPrev = i > 0 ? num(b.periods[i - 1].rev) : null;
    return c;
  }
  function assess(b) {
    const per = b.periods.map((p, i) => {
      const bad = KEYS.filter(k => Number.isNaN(num(p[k]))), miss = NEED.filter(k => num(p[k]) === null);
      if (bad.length || miss.length) return { label: p.label, bad, miss };
      const c = company(b, i); return { label: p.label, c, r: E.rate(c) };
    });
    const last = per[per.length - 1], prev = per.length > 1 ? per[per.length - 2] : null;
    return { per, last, prev: prev && prev.r ? prev : null, agency: E.average([b.sp, b.mdy, b.fitch]), own: E.average([b.own]), drop: last.r ? E.lever(last.c, 'ebitda', 1) : null };
  }

  // ---------- formatting ----------
  const f1 = (x, d = 1) => x.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }).replace(/^-/, '−');
  const lev = r => r.ebitda <= 0 ? 'negative EBITDA' : r.net <= 0 ? 'net cash' : f1(r.net / r.ebitda) + 'x';
  const cover = r => r.interest <= 0 ? 'no interest' : r.ebitda / r.interest > 99 ? 'over 99x' : f1(r.ebitda / r.interest) + 'x';
  const fcfd = r => r.debt > 0 ? f1(100 * r.fcf / r.debt, 0) + '%' : 'no debt';
  const notches = n => `${n} ${n === 1 ? 'notch' : 'notches'}`;
  const signed = x => (Math.abs(x) < 0.05 ? '0.0' : (x > 0 ? '+' : '−') + f1(Math.abs(x)));
  const pc = x => f1(100 * x, 0) + '%', ex = x => f1(Math.exp(x)) + 'x';
  const SHOW = { // measures shown for each driver: [text for a value set]
    size: x => '$' + (v => f1(v, v < 10 ? 1 : 0))(Math.exp(x.size) * M.inflation) + 'bn revenue', growth: x => pc(x.growth), profit: x => pc(x.margin) + ' margin',
    leverage: x => (x.lev >= 12 ? '12x or more' : x.lev <= 0 ? 'net cash' : f1(x.lev) + 'x net'), cover: x => ex(x.cov), cashflow: x => pc(x.ffo) + ' FFO, ' + pc(x.fcf) + ' FCF',
    cash: x => pc(x.cash), wc: x => pc(x.wc) + ' of revenue'
  };
  const band = k => Object.fromEntries(M.nums.map((n, i) => [n, M.bands[k][i]]));

  // ---------- portfolio table ----------
  const W = 330, X = s => 8 + (Math.min(20, Math.max(1, s)) - 1) / 19 * (W - 16), TICK = [1, 6, 9, 12, 15, 18];
  function strip(a) {
    const r = a.last.r; let h = TICK.map(t => `<line x1="${X(t)}" x2="${X(t)}" y1="0" y2="34" stroke="#dde2e9"/>`).join('') + `<line x1="${X(10.5)}" x2="${X(10.5)}" y1="0" y2="34" stroke="#8d99a8" stroke-dasharray="3 3"/>`;
    if (r) h += `<rect x="${X(r.low)}" y="12.5" width="${X(r.high) - X(r.low)}" height="9" fill="#b9c7d8"/>`;
    if (a.own) h += `<rect x="${X(a.own) - 1.5}" y="5" width="3" height="24" fill="#a8322d"/>`;
    if (r) h += `<circle cx="${X(r.anchor)}" cy="17" r="7.5" fill="#14263f" stroke="#fff" stroke-width="2"/>`;
    if (a.agency) h += `<rect x="${X(a.agency) - 4.5}" y="12.5" width="9" height="9" fill="#c9a45c" stroke="#fff" stroke-width="1.5" transform="rotate(45 ${X(a.agency)} 17)"/>`;
    const t = r ? `Anchor ${r.rating}, likely range ${E.label(r.high)} to ${E.label(r.low)}${a.agency ? ', agencies ' + E.label(a.agency) : ''}${a.own ? ', your rating ' + E.label(a.own) : ''}` : 'No anchor yet';
    return `<svg viewBox="0 0 ${W} 34" role="img" aria-label="${t}"><title>${t}</title>${h}</svg>`;
  }
  function spark(a) {
    const v = a.per.map(p => p.r ? p.r.anchor : null); if (v.filter(x => x != null).length < 2) return '';
    const ok = v.filter(x => x != null), mid = (Math.min(...ok) + Math.max(...ok)) / 2, half = Math.max(3, (Math.max(...ok) - Math.min(...ok)) / 2);
    const pt = v.map((x, i) => x == null ? null : [6 + i * 72 / (v.length - 1), 17 + (x - mid) / half * 12]).filter(Boolean), z = pt[pt.length - 1];
    return `<svg class="spark" viewBox="0 0 84 34" aria-hidden="true"><polyline points="${pt.map(p => p.join()).join(' ')}" fill="none" stroke="#1f3a5f" stroke-width="2"/><circle cx="${z[0]}" cy="${z[1]}" r="4" fill="#14263f"/></svg>`;
  }
  const step = a => a.prev && a.last.r ? Math.round(a.prev.r.anchor) - Math.round(a.last.r.anchor) : null; // positive = better
  function gapText(a) {
    const ref = a.own || a.agency; if (!ref || !a.last.r) return '–';
    const d = Math.round(ref) - Math.round(a.last.r.anchor); return d ? `${notches(Math.abs(d))} ${d > 0 ? 'higher' : 'lower'}` : 'same';
  }
  function portfolio() {
    $('ph').innerHTML = `<tr><th>Borrower</th><th>Anchor</th><th class="sc"><svg viewBox="0 0 ${W} 16" style="height:16px" aria-hidden="true">${TICK.map(t => `<text x="${X(t)}" y="12" text-anchor="${t === 1 ? 'start' : 'middle'}">${E.SCALE[t - 1]}</text>`).join('')}</svg></th><th>Change</th><th>Trend</th><th class="num">Net debt /<br>EBITDA</th><th class="num">Interest<br>cover</th><th class="num">EBITDA fall<br>to lose a notch</th><th>Gap to other rating</th></tr>`;
    $('pb').innerHTML = S.list.map((b, i) => {
      const a = R[i], r = a.last.r, d = step(a);
      return `<tr data-i="${i}"${i === S.sel ? ' class="on"' : ''}><td><button class="nm" aria-pressed="${i === S.sel}">${esc(b.name || 'Unnamed borrower')}<small>${esc(a.last.label)}</small></button></td>` + (r
        ? `<td class="r">${r.rating}</td><td class="sc">${strip(a)}</td><td>${d === null ? '–' : d === 0 ? 'none' : `<span class="${d > 0 ? 'up' : 'down'}">${notches(Math.abs(d))} ${d > 0 ? 'up' : 'down'}</span>`}</td><td>${spark(a)}</td><td class="num">${lev(r)}</td><td class="num">${cover(r)}</td><td class="num">${a.drop === null ? 'over 90%' : pc(-a.drop)}</td><td>${gapText(a)}</td>`
        : `<td class="r">–</td><td colspan="7">${esc(problem(a.last))}</td>`) + '</tr>';
    }).join('') || '<tr><td colspan="9">No borrowers yet. Add one, import a CSV file or load the sample.</td></tr>';
    $('pb').querySelectorAll('tr[data-i]').forEach(t => { t.onclick = () => { S.sel = +t.dataset.i; form(); go(); }; });
  }
  const join = l => l.join(', ').replace(/, ([^,]*)$/, ' and $1');
  const problem = p => p.bad.length ? `Not a number: ${join(p.bad.map(k => NAME[k].toLowerCase().replace('ebitda', 'EBITDA')))}.` : `Still needs ${join(p.miss.map(k => NAME[k].toLowerCase().replace('ebitda', 'EBITDA')))}.`;

  // ---------- one borrower ----------
  function detail() {
    const b = S.list[S.sel], a = R[S.sel]; $('borrower').hidden = $('figures').hidden = !b; if (!b) return;
    const r = a.last.r; $('bname').textContent = b.name || 'Unnamed borrower'; $('fh').textContent = 'Figures for ' + (b.name || 'unnamed borrower');
    trend(b, a); $('detail').hidden = !r; $('rating').textContent = r ? r.rating : '–';
    if (!r) { $('under').textContent = problem(a.last); $('flags').innerHTML = ''; return; }
    $('under').textContent = `${E.MOODYS[Math.round(r.anchor) - 1]} on Moody’s scale, ${a.last.label}. Likely range ${E.label(r.high)} to ${E.label(r.low)}. Ranges built this way held the actual rating for ${pc(M.cover[0])} of companies in the test.`;
    $('flags').innerHTML = flags(b, a).map(t => `<li>${esc(t)}</li>`).join('');
    drivers(a); gap(b, a); stress(); peers(b, a);
  }
  function flags(b, a) {
    const r = a.last.r, x = r.x, o = [], q = k => M.nums.indexOf(k);
    if (r.revUsd < 500) o.push(`Revenue is about $${f1(r.revUsd, 0)} million. Few rated companies are this small, so the anchor is an extrapolation and may be too generous.`);
    if (r.held) o.push(`Interest cover is below 1.5x. Rated companies in that position had a median rating of B, so the anchor is held there. From the other figures alone the model would say ${E.label(r.raw)}.`);
    if (x.gross > 8 || r.ebitda <= 0) o.push('Debt is very high for these earnings. Few rated companies look like this, so the true standing may be weaker than the anchor.');
    else if (r.anchor > 13.5) o.push('The model tends to rate distressed companies too high. Check liquidity and near-term maturities before relying on this anchor.');
    const odd = [['margin', 'EBITDA margin'], ['roa', 'return on assets'], ['growth', 'revenue growth'], ['wc', 'working capital']].filter(([k]) => x[k] < M.q01[q(k)] || x[k] > M.q99[q(k)]).map(k => k[1]);
    if (odd.length) o.push(`Unusual compared with rated companies: ${join(odd)}. Check the input, or treat the result with more care.`);
    const g = toObj(b.geo), t = Object.values(g).reduce((s, v) => s + v, 0), us = (g.us || 0) / (t || 1);
    if (t && us < 0.5) o.push('Most revenue is outside the United States. Country risk is not in the anchor, so judge it separately.');
    return o;
  }
  function trend(b, a) {
    const n = a.per.length, H = 240, w = Math.max(320, $('trend').parentNode.clientWidth), ok = a.per.filter(p => p.r), L = 50, Rr = 56;
    $('trend').setAttribute('viewBox', `0 0 ${w} ${H}`);
    if (!ok.length) { $('trend').innerHTML = '<text x="0" y="24">The chart appears once a period is complete.</text>'; return; }
    const all = ok.flatMap(p => [p.r.low, p.r.high]).concat(a.agency || [], a.own || []), lo = Math.max(1, Math.floor(Math.min(...all)) - 1), hi = Math.min(20, Math.ceil(Math.max(...all)) + 1);
    const y = s => 12 + (s - lo) / (hi - lo) * (H - 46), x = i => n === 1 ? (L + w - Rr) / 2 : L + 24 + i * (w - L - Rr - 48) / (n - 1);
    let h = ''; for (let s = lo; s <= hi; s++) if ((s - lo) % 2 === 0) h += `<line x1="${L}" x2="${w - Rr}" y1="${y(s)}" y2="${y(s)}" stroke="#dde2e9"/><text x="${L - 8}" y="${y(s) + 4}" text-anchor="end">${E.SCALE[s - 1]}</text>`;
    a.per.forEach((p, i) => { h += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${esc(p.label)}</text>`; if (p.r) h += `<rect x="${x(i) - 9}" y="${y(p.r.low)}" width="18" height="${y(p.r.high) - y(p.r.low)}" fill="#b9c7d8"/>`; });
    const near = a.agency && a.own && Math.abs(a.agency - a.own) < 1;
    if (a.agency) h += `<line x1="${L}" x2="${w - Rr}" y1="${y(a.agency)}" y2="${y(a.agency)}" stroke="#a88a4b" stroke-width="2"/><text class="lb" x="${w - Rr + 5}" y="${y(a.agency) + (near ? -4 : 4)}">Agency</text>`;
    if (a.own) h += `<line x1="${L}" x2="${w - Rr}" y1="${y(a.own)}" y2="${y(a.own)}" stroke="#a8322d" stroke-width="2"/><text class="lb" x="${w - Rr + 5}" y="${y(a.own) + (near ? 12 : 4)}">Yours</text>`;
    const pts = a.per.map((p, i) => p.r ? [x(i), y(p.r.anchor), p] : null).filter(Boolean);
    h += `<polyline points="${pts.map(p => p[0] + ',' + p[1]).join(' ')}" fill="none" stroke="#14263f" stroke-width="2"/>` + pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="6.5" fill="#14263f" stroke="#fff" stroke-width="2" data-t="${esc(`<b>${esc(p[2].label)}: ${p[2].r.rating}</b><br>Range ${E.label(p[2].r.high)} to ${E.label(p[2].r.low)}<br>Net debt / EBITDA ${lev(p[2].r)}, cover ${cover(p[2].r)}`)}" tabindex="0"/><text class="hv" x="${p[0] + 12}" y="${p[1] - 9}">${p[2].r.rating}</text>`).join('');
    $('trend').innerHTML = h; $('trend').setAttribute('aria-label', 'Anchor by period: ' + ok.map(p => `${p.label} ${p.r.rating}`).join(', ')); tips($('trend'));
  }
  function drivers(a) {
    const r = a.last.r, now = E.explain(r.x, a.last.c.inds), was = a.prev ? E.explain(a.prev.r.x, a.prev.c.inds) : null;
    const total = Object.values(now.effects).reduce((s, v) => s + Math.abs(v), 0) || 1, max = Math.max(1, ...Object.values(now.effects).map(Math.abs));
    const T = ['BBB', 'BB', 'B'].map(k => [k, band(k)]), rows = [...E.DRIVERS].sort((p, q) => Math.abs(now.effects[q.id]) - Math.abs(now.effects[p.id]));
    $('drivelead').textContent = `The median rated company sits at ${E.label(now.start)}. The bars show how many notches each driver moves this borrower up or down from there.`;
    $('dh').innerHTML = `<tr><th>Driver</th><th>This borrower</th><th>Effect, notches</th><th class="num">Weight<br>here</th><th class="num">Weight across<br>all companies</th>${was ? `<th class="num">Change since<br>${esc(a.prev.label)}</th>` : ''}${T.map(t => `<th>Typical ${t[0]}</th>`).join('')}</tr>`;
    const sectors = Object.keys(a.last.c.inds).map(k => E.SECTORS[k]).join(', ') || E.SECTORS.industrial;
    $('db').innerHTML = rows.map(d => {
      const e = -now.effects[d.id], c = was ? was.effects[d.id] - now.effects[d.id] : 0, w = Math.abs(e) / max * 72;
      return `<tr><td><b>${d.name}</b></td><td>${d.id === 'sector' ? esc(sectors) : SHOW[d.id](r.x)}</td><td><div class="fx"><svg viewBox="0 0 150 22" preserveAspectRatio="none" aria-hidden="true"><rect x="${e >= 0 ? 75 : 75 - w}" y="4" width="${w}" height="14" fill="${e >= 0 ? '#1f3a5f' : '#a8322d'}"/><line x1="75" x2="75" y1="0" y2="22" stroke="#5d6673"/></svg><span class="num">${signed(e)}</span></div></td><td class="num">${pc(Math.abs(e) / total)}</td><td class="num">${pc(M.weights[d.id])}</td>${was ? `<td class="num ${c > 0.05 ? 'up' : c < -0.05 ? 'down' : ''}">${signed(c)}</td>` : ''}${T.map(t => `<td>${d.id === 'sector' ? '–' : SHOW[d.id](t[1])}</td>`).join('')}</tr>`;
    }).join('');
  }
  function gap(b, a) {
    const r = a.last.r, refs = [['Your own rating', a.own], ['The agency average', a.agency]].filter(x => x[1]);
    if (!refs.length) { $('gap').innerHTML = '<p>Enter your own rating or an agency rating under Figures to see how far the anchor is from it and what explains the difference.</p>'; return; }
    const e = E.explain(r.x, a.last.c.inds).effects;
    $('gap').innerHTML = refs.map(([n, v]) => {
      const g = Math.round(v) - Math.round(r.anchor), s = E.gapShare(v - r.anchor); // g > 0: anchor is better
      if (!g) return `<p><b>${n} is ${E.label(v)}, the same as the anchor.</b></p>`;
      const pull = E.DRIVERS.map(d => [d.name.toLowerCase(), -e[d.id] * Math.sign(g)]).filter(x => x[1] > 0.15).sort((p, q) => q[1] - p[1]).slice(0, 3);
      return `<p><b>${n} is ${E.label(v)}. The anchor is ${notches(Math.abs(g))} ${g > 0 ? 'higher' : 'lower'}.</b> In the test, ${pc(s)} of companies had a gap at least this large, so ${s > 0.35 ? 'this is within the normal error of the model' : s > 0.12 ? 'it is worth a closer look' : 'it is unusual and needs an explanation'}.${pull.length ? ` The figures that pull the anchor ${g > 0 ? 'up' : 'down'} most: ${join(pull.map(p => p[0]))}.` : ''}</p>`;
    }).join('') + (refs.every(x => Math.round(x[1]) === Math.round(r.anchor)) ? '' : `<p>Reasons for a gap that the figures do not show:</p><ul><li>expected deleveraging, acquisitions or a refinancing</li><li>sponsor or parent behaviour and support</li><li>liquidity, maturities and covenants</li><li>market position, customer concentration and contracts</li></ul>`);
  }
  function stress() {
    const a = R[S.sel]; const [e, d, i] = ['s1', 's2', 's3'].map(k => $(k).value / 100);
    $('o1').textContent = pc(e); $('o2').textContent = pc(d); $('o3').textContent = pc(i); if (!a || !a.last.r) return;
    const r = a.last.r, q = E.rate(E.scenario(a.last.c, { ebitda: -e, debt: d, rate: i })), n = Math.round(q.anchor) - Math.round(r.anchor);
    $('sres').innerHTML = `<b>${q.rating}</b> ${n ? `after stress, ${notches(Math.abs(n))} ${n > 0 ? 'lower' : 'higher'}` : e || d || i ? 'after stress, unchanged' : 'today'}. Net debt / EBITDA ${lev(q)}, interest cover ${cover(q)}.`;
    const t = (k, dir) => { const v = E.lever(a.last.c, k, dir); return v === null ? 'not within reach' : `${v > 0 ? '+' : '−'}${pc(Math.abs(v))}`; };
    $('levers').innerHTML = `<table><thead><tr><th>Change alone that moves the anchor</th><th class="num">One notch up</th><th class="num">One notch down</th></tr></thead><tbody><tr><td>EBITDA</td><td class="num">${t('ebitda', -1)}</td><td class="num">${t('ebitda', 1)}</td></tr><tr><td>Debt</td><td class="num">${t('debt', -1)}</td><td class="num">${t('debt', 1)}</td></tr></tbody></table>`;
  }
  const row = (name, r, ag, cls) => `<tr${cls ? ' class="me"' : ''}><td>${esc(name)}</td>${ag.map(x => `<td class="num">${esc(x || '–')}</td>`).join('')}<td class="num">${r.rating}</td><td class="num">${f1(r.revUsd / 1000)}</td><td class="num">${r.revUsd > 0 ? pc(r.x.margin) : '–'}</td><td class="num">${lev(r)}</td><td class="num">${cover(r)}</td><td class="num">${fcfd(r)}</td></tr>`;
  function peers(b, a) {
    const pool = P.filter(p => p.name.toLowerCase() !== b.name.trim().toLowerCase()), near = E.nearest(a.last.c, pool, 6);
    const list = showAll ? pool.map(p => ({ p })).sort((x, y) => (act(x.p) || 99) - (act(y.p) || 99)) : near;
    const v = near.map(x => act(x.p)).filter(Boolean).sort((x, y) => x - y);
    $('peert').textContent = near[0].dist > 1.5 ? 'None of the rated companies on file is close to this borrower. The list shows the nearest, so use it with care.' : `Chosen by their figures and industry, not their ratings. Agencies rate the six closest between ${E.label(v[0])} and ${E.label(v[v.length - 1])}. This is a cross-check and does not change the anchor.`;
    $('pt').innerHTML = row(b.name || 'This borrower', a.last.r, [b.sp, b.mdy, b.fitch], 1) + list.map(x => row(x.p.name, E.rate(x.p), [x.p.sp, x.p.mdy, x.p.fitch])).join('');
    $('all').textContent = showAll ? 'Show only the closest' : 'Show all rated companies'; $('all').setAttribute('aria-pressed', showAll);
  }
  const act = p => E.average([p.sp, p.mdy, p.fitch]);

  // ---------- figures form ----------
  const indOpts = v => Object.entries(E.SECTORS).map(([k, n]) => `<option value="${k}"${k === v ? ' selected' : ''}>${n}</option>`).join('');
  const geoOpts = v => Object.entries(E.REGIONS).map(([k, n]) => `<option value="${k}"${k === v ? ' selected' : ''}>${n}</option>`).join('');
  function split(box, b, key, opts, what, all) {
    const rows = b[key];
    $(box).innerHTML = rows.map((r, i) => `<div class="sp"><select id="${key}${i}" aria-label="${what} ${i + 1}">${opts(r[0])}</select><input id="${key}p${i}" inputmode="decimal" aria-label="Share of ${what} ${i + 1} in percent" value="${esc(r[1])}"><button data-rm="${i}" aria-label="Remove ${what} ${i + 1}"${rows.length < 2 ? ' disabled' : ''}>×</button></div>`).join('') + `<button class="link" data-add>Add ${what}</button><p class="hint" data-sum></p>`;
    const sum = () => { const t = rows.reduce((s, r) => s + (num(r[1]) || 0), 0); $(box).querySelector('[data-sum]').textContent = Math.abs(t - 100) > 0.5 ? `Shares add up to ${f1(t, 0)}%. They are scaled to 100%.` : ''; };
    rows.forEach((r, i) => { $(key + i).onchange = e => { r[0] = e.target.value; go(); }; $(key + 'p' + i).oninput = e => { r[1] = e.target.value; sum(); later(); }; });
    const redo = () => { split(box, b, key, opts, what, all); go(); };
    $(box).querySelectorAll('[data-rm]').forEach(t => { t.onclick = () => { rows.splice(+t.dataset.rm, 1); redo(); }; });
    $(box).querySelector('[data-add]').onclick = () => { const used = rows.map(r => r[0]); rows.push([all.find(k => !used.includes(k)) || all[0], '0']); redo(); };
    sum();
  }
  function form() {
    const b = S.list[S.sel]; if (!b) return;
    $('name').value = b.name; $('cur').value = b.cur; $('fx').value = b.fx; RK.forEach(k => { $(k).value = b[k]; });
    $('fxrow').hidden = $('fxhint').hidden = b.cur === 'USD';
    split('indsplit', b, 'inds', indOpts, 'industry', Object.keys(E.SECTORS)); split('geosplit', b, 'geo', geoOpts, 'region', Object.keys(E.REGIONS));
    $('gh').innerHTML = `<tr><th>Period</th>${b.periods.map((p, i) => `<th><input data-p="${i}" data-k="label" aria-label="Name of period ${i + 1}" value="${esc(p.label)}"></th>`).join('')}</tr>`;
    $('gb').innerHTML = ROWS.map(([k, n]) => n ? `<tr><td>${n}</td>${b.periods.map((p, i) => `<td><input data-p="${i}" data-k="${k}" inputmode="decimal" autocomplete="off" aria-label="${n}, ${esc(p.label)}" value="${esc(p[k])}"></td>`).join('')}</tr>` : `<tr class="g"><td>${k}</td>${b.periods.map(() => '<td></td>').join('')}</tr>`).join('');
    document.querySelectorAll('.grid input').forEach(t => { t.oninput = () => { b.periods[+t.dataset.p][t.dataset.k] = t.value; if (t.dataset.k !== 'label') t.setAttribute('aria-invalid', Number.isNaN(num(t.value))); later(); }; });
    $('rmp').disabled = b.periods.length < 2;
  }

  // ---------- CSV ----------
  const HEAD = ['borrower', 'period', 'currency', 'usd_per_unit', 'industries', 'regions', 'own_rating', 'sp', 'moodys', 'fitch', ...KEYS];
  const cell = v => { let s = String(v ?? ''); if (/^[=+@\t\r]/.test(s) || (/^-/.test(s) && !Number.isFinite(num(s)))) s = "'" + s; return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }; // a leading quote stops spreadsheets running text as a formula
  function download(name, rows) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
  function parseCsv(t) {
    t = t.replace(/^\ufeff/, ''); const first = t.split('\n')[0], sep = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ';' : ',';
    const rows = [[]]; let s = '', q = false;
    for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === '"') { if (t[i + 1] === '"') { s += c; i++; } else q = false; } else s += c; } else if (c === '"') q = true; else if (c === sep) { rows[rows.length - 1].push(s); s = ''; } else if (c === '\n') { rows[rows.length - 1].push(s); s = ''; rows.push([]); } else if (c !== '\r') s += c; }
    rows[rows.length - 1].push(s); return rows.filter(r => r.some(x => x.trim()));
  }
  function readCsv(text) {
    const [h, ...rows] = parseCsv(text), col = h.map(x => x.trim().toLowerCase()), low = Object.fromEntries(HEAD.map(k => [k.toLowerCase(), k])), out = [], bad = [];
    if (!col.includes('borrower') || !col.includes('rev')) throw new Error('head');
    const shares = (t, table, dflt) => { const r = String(t || '').split(/[|;]/).map(x => x.split(':').map(y => y.trim())).filter(x => table[x[0]]); return r.length ? r.map(x => [x[0], x[1] || '100']) : dflt; };
    rows.forEach((r, n) => {
      const o = {}; col.forEach((c, i) => { if (low[c]) o[low[c]] = (r[i] || '').trim().replace(/^'(?=[=+@-])/, ''); });
      if (!o.borrower) { bad.push(n + 2); return; }
      let b = out.find(x => x.name === o.borrower);
      if (!b) { const cur = FX[o.currency] ? o.currency : 'USD'; b = borrower({ name: o.borrower, cur, fx: o.usd_per_unit || String(FX[cur]), inds: shares(o.industries, E.SECTORS, [['industrial', '100']]), geo: shares(o.regions, E.REGIONS, [['us', '100']]), periods: [] }); out.push(b); }
      [['own', 'own_rating'], ['sp', 'sp'], ['mdy', 'moodys'], ['fitch', 'fitch']].forEach(([k, c]) => { const v = (o[c] || '').replace('−', '-'); if (E.toNum(v)) b[k] = k === 'mdy' ? E.MOODYS[E.toNum(v) - 1] : E.SCALE[E.toNum(v) - 1]; });
      b.periods.push(period(o.period || `Period ${b.periods.length + 1}`, o));
    });
    if (!out.length) throw new Error('empty'); return { out, bad };
  }

  // ---------- accuracy section ----------
  function accuracy() {
    const D = P.map(p => ({ p, a: act(p), m: E.rate(p) })).filter(d => d.a), err = D.map(d => Math.abs(d.m.anchor - d.a)), low = D.filter(d => d.a > 10.5), mean = v => v.reduce((s, x) => s + x, 0) / v.length;
    const x = s => 52 + (s - 1) / 17 * 480, y = s => 384 - (s - 1) / 17 * 350, T = [1, 3, 6, 9, 12, 15, 18];
    let h = `<polygon points="${x(1)},${y(3)} ${x(16)},${y(18)} ${x(18)},${y(18)} ${x(18)},${y(16)} ${x(3)},${y(1)} ${x(1)},${y(1)}" fill="#e9edf2"/>` + T.map(t => `<line x1="52" x2="532" y1="${y(t)}" y2="${y(t)}" stroke="#dde2e9"/><text x="44" y="${y(t) + 4}" text-anchor="end">${E.SCALE[t - 1]}</text><text x="${x(t)}" y="404" text-anchor="middle">${E.SCALE[t - 1]}</text>`).join('');
    h += `<line x1="${x(1)}" y1="${y(1)}" x2="${x(18)}" y2="${y(18)}" stroke="#8d99a8"/><text x="292" y="426" text-anchor="middle">Average agency rating</text><text x="52" y="20">Anchor (stronger at the bottom). Shaded: within two notches</text>`;
    h += D.map(d => `<circle class="dot" tabindex="0" cx="${x(d.a)}" cy="${y(d.m.anchor)}" r="6.5" data-t="${esc(`<b>${esc(d.p.name)}</b><br>Agencies ${E.label(d.a)}, anchor ${d.m.rating}`)}"/>`).join('');
    h += D.filter(d => Math.abs(d.m.anchor - d.a) > 2.8).map(d => `<text class="lb" x="${x(d.a) + 11}" y="${y(d.m.anchor) + 4}">${esc(d.p.name)}</text>`).join('');
    $('sc').innerHTML = h; tips($('sc'));
    $('acc').innerHTML = `<b>On ${D.length} companies as they are today, the anchor misses the average agency rating by ${f1(mean(err))} notches.</b> ${pc(err.filter(e => e <= 2).length / D.length)} are within two notches. For the ${low.length} rated BB+ or lower the miss is ${f1(mean(low.map(d => Math.abs(d.m.anchor - d.a))))}. The model never saw their current figures or ratings, though some were in the 2010 to 2016 training data.`;
    $('bandt').innerHTML = M.byBand.map(b => `<tr><td>${b.name}</td><td class="num">${f1(b.n, 0)}</td><td class="num">${f1(b.mae)}</td><td class="num">${pc(b.w2)}</td></tr>`).join('');
    $('bandn').textContent = `Larger test on 2010 to 2016 data. Each of the ${M.companies} companies was estimated by a model that had never seen it. Average miss ${f1(M.results.anchor.cv.mae)} notches.`;
    $('ntrain').textContent = `${f1(M.rows, 0)} yearly accounts of ${M.companies} rated companies outside banking and insurance`;
  }
  function tips(svg) {
    const t = $('tip'); svg.querySelectorAll('[data-t]').forEach(c => {
      const on = () => { const r = c.getBoundingClientRect(); t.innerHTML = c.dataset.t; t.style.opacity = 1; t.style.left = Math.max(8, Math.min(innerWidth - 270, r.left + 14)) + 'px'; t.style.top = Math.max(8, r.top - t.offsetHeight - 6) + 'px'; }, off = () => { t.style.opacity = 0; };
      c.onpointerenter = c.onfocus = on; c.onpointerleave = c.onblur = off;
    });
  }

  // ---------- wiring ----------
  let timer = 0; const later = () => { clearTimeout(timer); timer = setTimeout(go, 150); };
  function go() { clearTimeout(timer); S.sel = Math.min(S.sel, Math.max(0, S.list.length - 1)); R = S.list.map(assess); keep(); portfolio(); detail(); }
  const say = t => { $('msg').textContent = t; };
  const opts = l => '<option value="">None</option>' + l.map(x => `<option>${x}</option>`).join('');
  $('cur').innerHTML = Object.keys(FX).map(k => `<option>${k}</option>`).join('');
  RK.forEach(k => { $(k).innerHTML = opts(k === 'mdy' ? E.MOODYS : E.SCALE); $(k).onchange = e => { S.list[S.sel][k] = e.target.value; go(); }; });
  $('name').oninput = e => { S.list[S.sel].name = e.target.value; later(); };
  $('fx').oninput = e => { S.list[S.sel].fx = e.target.value; later(); };
  $('cur').onchange = e => { const b = S.list[S.sel]; b.cur = e.target.value; b.fx = String(FX[b.cur]); form(); go(); };
  $('add').onclick = () => { S.list.push(borrower({})); S.sel = S.list.length - 1; form(); go(); $('figures').scrollIntoView(); $('name').focus({ preventScroll: true }); };
  $('addp').onclick = () => { const b = S.list[S.sel], y = /^(.*?)(\d{4})$/.exec(b.periods[b.periods.length - 1].label); b.periods.push(period(y ? y[1] + (+y[2] + 1) : `Period ${b.periods.length + 1}`)); form(); go(); };
  $('rmp').onclick = () => { S.list[S.sel].periods.pop(); form(); go(); };
  let gone = null;
  $('rmb').onclick = () => { gone = [S.sel, S.list.splice(S.sel, 1)[0]]; S.sel = 0; form(); go(); $('msg').innerHTML = `Removed ${esc(gone[1].name || 'the borrower')}. <button class="link" id="undo">Undo</button>`; $('undo').onclick = () => { S.list.splice(gone[0], 0, gone[1]); S.sel = gone[0]; say(''); form(); go(); }; $('portfolio').scrollIntoView(); };
  let before = null;
  const swap = (list, text) => { before = S; S = { list, sel: 0 }; form(); go(); $('msg').innerHTML = `${esc(text)} <button class="link" id="undo">Undo</button>`; $('undo').onclick = () => { S = before; say(''); form(); go(); }; };
  $('sample').onclick = () => swap(sample(), 'Loaded the sample portfolio. Your earlier list was replaced.');
  $('export').onclick = () => download('anchor-ratings.csv', [[...HEAD, 'anchor', 'range_from', 'range_to'], ...S.list.flatMap((b, i) => b.periods.map((p, j) => { const r = R[i].per[j].r; return [b.name, p.label, b.cur, b.fx, b.inds.map(x => x.join(':')).join('|'), b.geo.map(x => x.join(':')).join('|'), b.own, b.sp, b.mdy, b.fitch, ...KEYS.map(k => { const n = num(p[k]); return n === null || Number.isNaN(n) ? p[k] : n; }), r ? r.rating : '', r ? E.label(r.low) : '', r ? E.label(r.high) : '']; }))]);
  $('template').onclick = () => { download('anchor-template.csv', [HEAD, ['Example Ltd', 'FY2025', 'USD', '1', 'software:70|media:30', 'us:60|uk:40', 'BB', '', '', '', ...KEYS.map(() => '')]]); say(`One row per borrower and period, oldest first. Industry codes: ${Object.keys(E.SECTORS).join(', ')}. Region codes: ${Object.keys(E.REGIONS).join(', ')}.`); };
  $('import').onclick = () => $('file').click();
  $('file').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try { const { out, bad } = readCsv(await f.text()); swap(out, `Imported ${out.length} ${out.length === 1 ? 'borrower' : 'borrowers'} and replaced the list.${bad.length ? ` Skipped rows without a borrower name: ${bad.join(', ')}.` : ''}`); }
    catch (x) { say('That file could not be read. It needs the column names from the empty template, starting with borrower and period.'); }
  };
  $('all').onclick = () => { showAll = !showAll; detail(); };
  ['s1', 's2', 's3'].forEach(k => { $(k).oninput = stress; });
  addEventListener('resize', () => { if (S.list[S.sel]) trend(S.list[S.sel], R[S.sel]); });

  let saved = null; try { saved = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* ignore */ }
  const good = saved && Array.isArray(saved.list) && saved.list.every(b => b && Array.isArray(b.periods) && b.periods.length && Array.isArray(b.inds) && Array.isArray(b.geo));
  S = good ? { list: saved.list.map(borrower), sel: +saved.sel || 0 } : { list: sample(), sel: 0 };
  if (!good) say('This is a sample portfolio of listed companies. Import a CSV file or add a borrower to use your own.');
  accuracy(); form(); go();
}
