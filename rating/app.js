{
  const E = window.Engine, M = window.MODEL, P = window.PEERS, $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const KEY = 'anchor-portfolio-v2', FX = { USD: 1, EUR: 1.15, GBP: 1.32, CHF: 1.24, JPY: 0.0065, CNY: 0.14, Other: 1 };
  // [key, name, plain explanation, required]
  const ROWS = [
    ['Earnings'], ['rev', 'Revenue', 'Total sales for the year. Top line of the income statement.', 1], ['revPrev', 'Revenue, year before', 'Shows growth. Leave blank if an earlier period is entered.'],
    ['ebitda', 'EBITDA', 'Operating profit plus depreciation and amortisation. Leave out one-off impairments.', 1], ['da', 'Depreciation and amortisation', 'Usually in the cash flow statement.', 1],
    ['Cash flow'], ['cfo', 'Operating cash flow', 'Cash from operating activities, in the cash flow statement.', 1], ['capex', 'Capital expenditure', 'Spending on property, equipment and software. Enter as a positive number.', 1],
    ['int', 'Interest paid', 'Cash interest, or interest expense if that is all you have.', 1], ['tax', 'Tax paid', 'Cash taxes. Blank counts as zero.'],
    ['Debt and cash'], ['debt', 'Total debt, including leases', 'Bank loans, bonds, overdrafts and lease liabilities, short and long term.', 1], ['leaseLT', 'Of which leases', 'The lease part of the figure above.'],
    ['leaseCost', 'Yearly lease cost', 'In the lease note. Estimated from the lease debt if blank.'], ['cash', 'Cash and liquid investments', 'Cash, deposits and securities that can be sold quickly.', 1],
    ['Balance sheet'], ['assets', 'Total assets', 'Bottom of the asset side of the balance sheet.', 1], ['eq', 'Shareholders’ equity', 'Improves the estimate. May be negative.'], ['re', 'Retained earnings', 'Accumulated profits or losses, inside equity. Improves the estimate.'],
    ['rec', 'Receivables', 'Money owed by customers.'], ['inv', 'Inventory', 'Blank counts as zero.'], ['pay', 'Payables', 'Money owed to suppliers.']
  ];
  const KEYS = ROWS.filter(r => r[1]).map(r => r[0]), NAME = Object.fromEntries(ROWS.filter(r => r[1]));
  const NEED = ROWS.filter(r => r[3]).map(r => r[0]);
  const RK = ['own', 'sp', 'mdy', 'fitch'];

  // ---------- state ----------
  let S = { list: [], sel: 0 }, showAll = false, R = [];
  const num = v => { // accepts 1,234.5 and (123); blank gives null, anything else NaN
    let t = String(v ?? '').trim().replace(/[\s,’']/g, ''); if (!t) return null;
    if (/^\(.*\)$/.test(t)) t = '-' + t.slice(1, -1);
    const n = Number(t); return Number.isFinite(n) ? n : NaN;
  };
  const period = (label, v = {}) => { const o = { label }; KEYS.forEach(k => { o[k] = v[k] == null ? '' : String(v[k]); }); return o; };
  const borrower = o => ({ name: '', cur: 'USD', fx: '1', own: '', sp: '', mdy: '', fitch: '', biz: '', vol: '', inds: [['industrial', '100']], geo: [['us', '100']], periods: [period('Latest')], ...o });
  const sample = () => window.SAMPLE.map(s => borrower({
    name: s.name, sp: s.r[0], mdy: s.r[1], fitch: s.r[2], inds: [[s.sector, '100']],
    periods: s.periods.map((p, i) => period(p.label, { ...p, ebitda: p.ebit + p.da, revPrev: i ? null : p.revPrev }))
  }));
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* storage may be blocked */ } };

  // ---------- calculation ----------
  const toObj = rows => { const o = {}; rows.forEach(([k, v]) => { const n = num(v); if (n > 0) o[k] = (o[k] || 0) + n; }); return o; };
  function company(b, i) {
    const p = b.periods[i], c = { inds: toObj(b.inds), geo: toObj(b.geo), fx: num(b.fx) || 1 };
    KEYS.forEach(k => { c[k] = num(p[k]); });
    c.leaseCur = 0; if (c.leaseCost == null && c.leaseLT) c.leaseCost = c.leaseLT * 0.2; // typical five-year lease book
    c.ebit = (c.ebitda || 0) - (c.da || 0);
    if (c.revPrev == null) c.revPrev = i > 0 ? num(b.periods[i - 1].rev) : null;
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
    capital: x => pc(x.eq) + ' equity, ' + pc(x.re) + ' retained', cash: x => pc(x.cash), wc: x => pc(x.wc) + ' of revenue'
  };
  const band = k => Object.fromEntries(M.nums.map((n, i) => [n, M.bands[k][i]]));

  // ---------- portfolio table ----------
  const W = 330, X = s => 8 + (Math.min(20, Math.max(1, s)) - 1) / 19 * (W - 16), TICK = [1, 6, 9, 12, 15, 18];
  const ticks = y => TICK.map(t => `<text x="${X(t)}" y="${y}" text-anchor="${t === 1 ? 'start' : 'middle'}">${E.SCALE[t - 1]}</text>`).join('');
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
  let filter = 'all';
  const gapOf = a => { const ref = a.own || a.agency; return ref && a.last.r ? Math.round(ref) - Math.round(a.last.r.anchor) : 0; };
  function portfolio() {
    const ups = R.filter(a => step(a) > 0).length, downs = R.filter(a => step(a) < 0).length, n = S.list.length, part = R.filter(a => !a.last.r).length;
    $('pfsum').textContent = `${n} ${n === 1 ? 'borrower' : 'borrowers'}. Since the period before, ${downs} weakened and ${ups} improved.${part ? ` ${part} still ${part === 1 ? 'needs' : 'need'} figures.` : ''}`;
    $('seg').querySelectorAll('button').forEach(t => t.setAttribute('aria-pressed', t.dataset.f === filter));
    $('ph').innerHTML = `<tr><th>Borrower</th><th>${help('Anchor')}</th><th class="sc"><svg viewBox="0 0 ${W} 16" style="height:16px" aria-hidden="true">${ticks(12)}</svg></th><th>Change</th><th>Trend</th><th class="num">Net debt /<br>EBITDA</th><th class="num">Interest<br>cover</th><th class="num">EBITDA fall to<br>lose a ${help('notch')}</th><th>Compared with<br>other rating</th></tr>`;
    const q = $('q').value.trim().toLowerCase(), val = a => a.last.r ? a.last.r.anchor : 99, room = a => a.drop === null ? 2 : -a.drop;
    const by = { none: () => 0, weak: (x, y) => val(R[y]) - val(R[x]), strong: (x, y) => val(R[x]) - val(R[y]), change: (x, y) => (step(R[x]) ?? 0) - (step(R[y]) ?? 0), room: (x, y) => room(R[x]) - room(R[y]), name: (x, y) => S.list[x].name.localeCompare(S.list[y].name) }[$('sort').value];
    const ids = S.list.map((b, i) => i).filter(i => S.list[i].name.toLowerCase().includes(q) && (filter === 'all' || (filter === 'down' ? step(R[i]) < 0 : Math.abs(gapOf(R[i])) >= 2))).sort(by);
    $('pb').innerHTML = ids.map(i => {
      const b = S.list[i], a = R[i], r = a.last.r, d = step(a);
      return `<tr data-i="${i}"><td><button class="nm">${esc(b.name || 'Unnamed company')}<small>${esc(a.last.label)}</small></button></td>` + (r
        ? `<td class="r">${r.rating}</td><td class="sc">${strip(a)}</td><td>${d === null ? '–' : d === 0 ? 'none' : `<span class="${d > 0 ? 'up' : 'down'}">${notches(Math.abs(d))} ${d > 0 ? 'up' : 'down'}</span>`}</td><td>${spark(a)}</td><td class="num">${lev(r)}</td><td class="num">${cover(r)}</td><td class="num">${a.drop === null ? 'over 90%' : pc(-a.drop)}</td><td>${gapText(a)}</td>`
        : `<td class="r">–</td><td colspan="7">Figures missing. Open to continue.</td>`) + '</tr>';
    }).join('') || '<tr><td colspan="9">No borrower matches. Clear the name filter or choose All.</td></tr>';
    $('pb').querySelectorAll('tr[data-i]').forEach(t => { t.onclick = () => open(+t.dataset.i); });
  }
  const join = l => l.join(', ').replace(/, ([^,]*)$/, ' and $1');
  const problem = p => p.bad.length ? `Not a number: ${join(p.bad.map(k => NAME[k].toLowerCase().replace('ebitda', 'EBITDA')))}.` : `Still needs ${join(p.miss.map(k => NAME[k].toLowerCase().replace('ebitda', 'EBITDA')))}.`;

  // ---------- one borrower ----------
  function detail() {
    const b = S.list[S.sel], a = R[S.sel]; if (!b) return;
    const r = a.last.r; $('bname').textContent = b.name || 'Unnamed company';
    $('bmeta').textContent = `${Object.keys(toObj(b.inds)).map(k => E.SECTORS[k]).join(', ')}. Latest figures: ${a.last.label}.`;
    $('ov').hidden = !r; $('incomplete').hidden = !!r;
    if (!r) { $('incomplete').innerHTML = `<h2>Almost there</h2><p>${esc(problem(a.last))}</p><button class="main" data-act="${b.periods.length > 1 ? 'figures' : 'resume'}">${b.periods.length > 1 ? 'Fill in the figures' : 'Continue entering figures'}</button>`; return; }
    $('rating').textContent = r.rating; $('under').innerHTML = `${E.MOODYS[Math.round(r.anchor) - 1]} on Moody’s scale<br>${help('Likely range')} ${E.label(r.high)} to ${E.label(r.low)}`;
    const ef = E.explain(r.x, a.last.c.inds).effects, l = E.DRIVERS.map(d => [d.name.toLowerCase(), -ef[d.id]]).sort((p, q) => q[1] - p[1]), good = l.filter(x => x[1] > 0.3).slice(0, 2), weak = l.filter(x => x[1] < -0.3).slice(-2).reverse(), d = step(a);
    $('says').textContent = `Companies with figures like these tend to be rated around ${r.rating}${r.anchor < 10.5 ? ', which is investment grade' : ', below investment grade'}. ${good.length ? `It is helped most by ${join(good.map(x => x[0]))}` : ''}${good.length && weak.length ? ' and held back by ' : weak.length ? 'It is held back by ' : ''}${weak.length ? join(weak.map(x => x[0])) : ''}${good.length || weak.length ? '.' : ''}${d ? ` That is ${notches(Math.abs(d))} ${d > 0 ? 'better' : 'weaker'} than in ${a.prev.label}.` : ''}`;
    $('ladder').innerHTML = `<svg viewBox="0 0 ${W} 14" aria-hidden="true">${ticks(10)}</svg>` + strip(a);
    $('flags').innerHTML = flags(b, a).map(t => `<li>${esc(t)}</li>`).join('');
    const T = ['BBB', 'BB', 'B'].map(k => band(k)), line = (n, v, f) => `<tr><td>${n}</td><td class="num"><b>${v}</b></td>${T.map(t => `<td class="num">${f(t)}</td>`).join('')}</tr>`;
    $('ratios').innerHTML = `<table><thead><tr><th></th><th class="num">Now</th><th class="num">Typical<br>BBB</th><th class="num">Typical<br>BB</th><th class="num">Typical<br>B</th></tr></thead><tbody>${line('Net debt / EBITDA', lev(r), t => f1(t.lev) + 'x')}${line('Interest cover', cover(r), t => ex(t.cov))}${line(help('FFO') + ' / debt', pc(r.x.ffo), t => pc(t.ffo))}${line('Free cash flow / debt', fcfd(r), t => pc(t.fcf))}${line('EBITDA margin', pc(r.x.margin), t => pc(t.margin))}</tbody></table>`;
    if (VIEW === 'overview') trend(b, a); drivers(a); gap(b, a); stress(); peers(b, a); agency(b, a);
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
      return `<tr><td><b>${help(d.name)}</b></td><td>${d.id === 'sector' ? esc(sectors) : SHOW[d.id](r.x)}</td><td><div class="fx"><svg viewBox="0 0 150 22" preserveAspectRatio="none" aria-hidden="true"><rect x="${e >= 0 ? 75 : 75 - w}" y="4" width="${w}" height="14" fill="${e >= 0 ? '#1f3a5f' : '#a8322d'}"/><line x1="75" x2="75" y1="0" y2="22" stroke="#5d6673"/></svg><span class="num">${signed(e)}</span></div></td><td class="num">${pc(Math.abs(e) / total)}</td><td class="num">${pc(M.weights[d.id])}</td>${was ? `<td class="num ${c > 0.05 ? 'up' : c < -0.05 ? 'down' : ''}">${signed(c)}</td>` : ''}${T.map(t => `<td>${d.id === 'sector' ? '–' : SHOW[d.id](t[1])}</td>`).join('')}</tr>`;
    }).join('');
  }
  function gap(b, a) {
    const r = a.last.r, refs = [['Your own rating', a.own], ['The agency average', a.agency]].filter(x => x[1]);
    if (!refs.length) { $('gap').innerHTML = '<p>No rating entered yet. Add your own or an agency rating to see how far the anchor is from it and what explains the difference.</p><button data-act="figures">Add a rating</button>'; return; }
    const e = E.explain(r.x, a.last.c.inds).effects;
    $('gap').innerHTML = refs.map(([n, v]) => {
      const g = Math.round(v) - Math.round(r.anchor), s = E.gapShare(v - r.anchor); // g > 0: anchor is better
      if (!g) return `<p><b>${n} is ${E.label(v)}, the same as the anchor.</b></p>`;
      const pull = E.DRIVERS.map(d => [d.name.toLowerCase(), -e[d.id] * Math.sign(g)]).filter(x => x[1] > 0.15).sort((p, q) => q[1] - p[1]).slice(0, 3);
      return `<p><b>${n} is ${E.label(v)}. The anchor is ${notches(Math.abs(g))} ${g > 0 ? 'higher' : 'lower'}.</b> In the test, ${pc(s)} of companies had a gap at least this large, so ${s > 0.35 ? 'this is within the normal error of the model' : s > 0.12 ? 'it is worth a closer look' : 'it is unusual and needs an explanation'}.${pull.length ? ` The figures that pull the anchor ${g > 0 ? 'up' : 'down'} most: ${join(pull.map(p => p[0]))}.` : ''}</p>`;
    }).join('') + (refs.every(x => Math.round(x[1]) === Math.round(r.anchor)) ? '' : `<p>Reasons for a gap that the figures do not show:</p><ul><li>expected deleveraging, acquisitions or a refinancing</li><li>sponsor or parent behaviour and support</li><li>liquidity, maturities and covenants</li><li>market position, customer concentration and contracts</li></ul>`);
  }
  function agency(b, a) {
    const c = a.last.c, main = Object.entries(toObj(b.inds)).sort((x, y) => y[1] - x[1])[0], auto = !main ? 'standard' : main[0] === 'utilities' ? 'low' : main[0] === 'staples' ? 'medial' : 'standard';
    const vol = b.vol || auto, rows = E.spView(c, vol), sel = b.biz === '' ? null : rows[+b.biz], real = E.toNum(b.sp), f = n => `${n}. ${E.SP.fin[n - 1]}`;
    const show = v => v === Infinity ? 'no debt' : v === -Infinity ? 'negative' : null, r0 = sel || rows[0], lv = r0.lev === Infinity ? 'no EBITDA' : f1(r0.lev) + 'x';
    $('biz').value = b.biz; $('vol').value = vol;
    $('spfin').innerHTML = `<table><thead><tr><th>Ratio</th><th class="num">Value</th><th>S&amp;P category</th></tr></thead><tbody><tr><td>${help('FFO')} / debt</td><td class="num">${show(r0.ffo) || f1(r0.ffo, 0) + '%'}</td><td>${f(r0.a)}</td></tr><tr><td>Debt / EBITDA</td><td class="num">${lv}</td><td>${f(r0.b)}</td></tr><tr><td><b>Financial risk profile</b></td><td></td><td><b>${f(r0.fin)}</b></td></tr></tbody></table>`;
    const fit = real ? Math.min(...rows.map(x => Math.abs(x.score - real))) : null;
    $('sprows').innerHTML = rows.map((x, i) => `<tr${x === sel ? ' class="me"' : ''}><td>${i + 1}.&nbsp;${x.name}${real && Math.abs(x.score - real) === fit ? `<small class="near">Closest to the actual ${b.sp}</small>` : ''}</td><td>${f(x.fin)}</td><td class="num"><b>${x.cell}</b></td></tr>`).join('');
    const d = (x, y) => { const n = Math.round(Math.abs(x - y)); return n ? `${notches(n)} ${x < y ? 'higher' : 'lower'}` : 'the same'; };
    $('spsum').innerHTML = `<div><span>Our anchor</span><b>${a.last.r.rating}</b></div><div><span>S&amp;P-style anchor</span><b>${sel ? sel.cell : '?'}</b></div><div><span>Actual S&amp;P rating</span><b>${b.sp || '–'}</b></div>`;
    $('sptext').textContent = !sel ? 'Choose a business risk profile above to complete the calculation. The table below shows the result for every choice.'
      : `The S&P-style anchor is ${d(sel.score, a.last.r.anchor)}${Math.round(Math.abs(sel.score - a.last.r.anchor)) ? ' than' : ' as'} our anchor.` + (real ? ` The actual rating is ${d(real, sel.score)}${Math.round(Math.abs(real - sel.score)) ? ' than the S&P-style anchor. That part comes from a different view of business risk, or from what S&P adds afterwards: diversification, capital structure, financial policy, liquidity, management, peer comparison and group support.' : ' as the S&P-style anchor.'}` : ' Enter the actual S&P rating under Figures to see what is left over.');
  }
  function stress() {
    const a = R[S.sel]; const [e, d, i] = ['s1', 's2', 's3'].map(k => $(k).value / 100);
    $('o1').textContent = pc(e); $('o2').textContent = pc(d); $('o3').textContent = pc(i); if (!a || !a.last.r) return;
    const r = a.last.r, q = E.rate(E.scenario(a.last.c, { ebitda: -e, debt: d, rate: i })), n = Math.round(q.anchor) - Math.round(r.anchor);
    $('sres').innerHTML = `<b>${q.rating}</b>${n ? `${notches(Math.abs(n))} ${n > 0 ? 'lower' : 'higher'} than today (${r.rating})` : e || d || i ? `No change from today (${r.rating})` : 'Today'}<p>Net debt / EBITDA ${lev(q)}</p><p>Interest cover ${cover(q)}</p>`;
    $('scen').querySelectorAll('button').forEach(t => t.setAttribute('aria-pressed', t.dataset.s === ['s1', 's2', 's3'].map(k => $(k).value).join()));
    const t = (k, dir) => { const v = E.lever(a.last.c, k, dir); return v === null ? 'not within reach' : `${v > 0 ? '+' : '−'}${pc(Math.abs(v))}`; };
    $('levers').innerHTML = `<table><thead><tr><th>This change alone moves the anchor</th><th class="num">One notch up</th><th class="num">One notch down</th></tr></thead><tbody><tr><td>EBITDA</td><td class="num">${t('ebitda', -1)}</td><td class="num">${t('ebitda', 1)}</td></tr><tr><td>Debt</td><td class="num">${t('debt', -1)}</td><td class="num">${t('debt', 1)}</td></tr></tbody></table>`;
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
    const b = S.list[S.sel]; if (!b) return; $('units').textContent = `Millions of ${b.cur === 'Other' ? 'your currency' : b.cur}, 12 months per period, oldest first.`;
    $('name').value = b.name; $('cur').value = b.cur; $('fx').value = b.fx; RK.forEach(k => { $(k).value = b[k]; });
    $('fxrow').hidden = $('fxhint').hidden = b.cur === 'USD';
    split('indsplit', b, 'inds', indOpts, 'industry', Object.keys(E.SECTORS)); split('geosplit', b, 'geo', geoOpts, 'region', Object.keys(E.REGIONS));
    $('gh').innerHTML = `<tr><th>Period</th>${b.periods.map((p, i) => `<th><input data-p="${i}" data-k="label" aria-label="Name of period ${i + 1}" value="${esc(p.label)}"></th>`).join('')}</tr>`;
    $('gb').innerHTML = ROWS.map(([k, n, , need]) => n ? `<tr><td>${help(n)}${need ? '' : ' <span class="hint">optional</span>'}</td>${b.periods.map((p, i) => `<td><input data-p="${i}" data-k="${k}" inputmode="decimal" autocomplete="off" aria-label="${n}, ${esc(p.label)}" value="${esc(p[k])}"></td>`).join('')}</tr>` : `<tr class="g"><td>${k}</td>${b.periods.map(() => '<td></td>').join('')}</tr>`).join('');
    document.querySelectorAll('.grid input').forEach(t => { t.oninput = () => { b.periods[+t.dataset.p][t.dataset.k] = t.value; if (t.dataset.k !== 'label') t.setAttribute('aria-invalid', Number.isNaN(num(t.value))); later(); }; });
    $('rmp').disabled = b.periods.length < 2;
  }

  // ---------- CSV ----------
  const HEAD = ['borrower', 'period', 'currency', 'usd_per_unit', 'industries', 'regions', 'own_rating', 'sp', 'moodys', 'fitch', 'business_risk', ...KEYS];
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
      if (o.borrower && o.borrower.startsWith('Industry codes:')) return; // help row of the template
      if (!o.borrower) { bad.push(n + 2); return; }
      let b = out.find(x => x.name === o.borrower);
      if (!b) { const cur = FX[o.currency] ? o.currency : 'USD'; b = borrower({ name: o.borrower, cur, fx: o.usd_per_unit || String(FX[cur]), inds: shares(o.industries, E.SECTORS, [['industrial', '100']]), geo: shares(o.regions, E.REGIONS, [['us', '100']]), periods: [] }); out.push(b); }
      [['own', 'own_rating'], ['sp', 'sp'], ['mdy', 'moodys'], ['fitch', 'fitch']].forEach(([k, c]) => { const v = (o[c] || '').replace('−', '-'); if (E.toNum(v)) b[k] = k === 'mdy' ? E.MOODYS[E.toNum(v) - 1] : E.SCALE[E.toNum(v) - 1]; });
      const z = E.SP.biz.findIndex(x => x.toLowerCase() === (o.business_risk || '').toLowerCase()); if (z >= 0) b.biz = String(z);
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
    $('acc').innerHTML = `<b>On ${D.length} companies as they are today, the anchor misses the average agency rating by ${f1(mean(err))} notches.</b> ${pc(err.filter(e => e <= 2).length / D.length)} are within two notches. For the ${low.length} rated BB+ or lower the miss is ${f1(mean(low.map(d => Math.abs(d.m.anchor - d.a))))}. The model never saw their current figures or ratings, though many were in the 2010 to 2016 training data. With all of them taken out of it, the miss is 1.3 notches.`;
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

  // ---------- help on terms ----------
  const TERMS = {
    'Anchor': 'The rating that companies with similar figures tend to get from the three large agencies. A starting point, not a final rating.',
    'Notch': 'One step on the rating scale, for example from BB+ to BB.',
    'Likely range': 'Where the actual rating fell for about four in five companies in the test.',
    'Investment grade': 'BBB- and above. Many lenders and funds treat this as the line between lower and higher risk.',
    'EBITDA': 'Earnings before interest, tax, depreciation and amortisation. A rough measure of cash earnings.',
    'FFO': 'Funds from operations: EBITDA minus interest and tax.',
    'Free cash flow': 'Operating cash flow minus capital expenditure.',
    'Interest cover': 'EBITDA divided by interest. Shows how easily the company can pay its interest.',
    'Leverage': 'Debt compared with yearly EBITDA. Lower is safer.',
    'Size': 'Revenue and total assets. Larger companies tend to be rated higher.',
    'Industry': 'How agencies have tended to rate companies in this industry with the same figures.',
    'Profitability': 'EBITDA margin and operating profit on assets.',
    'Revenue growth': 'Change in revenue from the year before.',
    'Cash flow to debt': 'FFO and free cash flow, each divided by total debt.',
    'Balance sheet': 'Equity, retained earnings and debt as a share of the balance sheet. Past losses weigh on it.',
    'Cash to debt': 'Cash and liquid investments divided by total debt.',
    'Business risk profile': 'S&P’s view of the industry, country and competitive position, from excellent to vulnerable.',
    'Financial risk profile': 'S&P’s view of debt compared with cash flow, from minimal to highly leveraged.',
    'Working capital': 'Receivables plus inventory minus payables, compared with revenue.'
  };
  const LOW = Object.fromEntries([...Object.entries(TERMS), ...ROWS.filter(r => r[1]).map(r => [r[1], r[2]])].map(([k, v]) => [k.toLowerCase(), v]));
  function help(t) { return LOW[t.toLowerCase()] ? `<button type="button" class="h" data-help="${esc(t)}">${t}</button>` : t; }
  let tipFor = null;
  function showHelp(el) {
    const t = $('tip'), r = el.getBoundingClientRect(); t.textContent = LOW[el.dataset.help.toLowerCase()]; t.style.opacity = 1; tipFor = el;
    t.style.left = Math.max(8, Math.min(innerWidth - 300, r.left)) + 'px'; t.style.top = (r.bottom + t.offsetHeight + 12 > innerHeight ? r.top - t.offsetHeight - 6 : r.bottom + 6) + 'px';
  }
  const hideHelp = () => { if (tipFor) { $('tip').style.opacity = 0; tipFor = null; } };
  document.addEventListener('pointerover', e => { const h = e.target.closest('[data-help]'); if (h) showHelp(h); else hideHelp(); });
  document.addEventListener('focusin', e => { const h = e.target.closest('[data-help]'); if (h) showHelp(h); else hideHelp(); });
  addEventListener('scroll', hideHelp, true);

  // ---------- guided entry ----------
  const STEPS = [
    ['The company', 'Who are you looking at?', 'The industry matters because agencies judge the same ratios differently from one industry to another.'],
    ['Earnings and cash flow', 'What does it earn?', ''],
    ['Debt and balance sheet', 'What does it owe and own?', ''],
    ['Compare', 'Does it already have a rating?', 'Optional. Enter your own view or an agency rating to see how far the anchor is from it.']
  ];
  const PART = { 1: ['rev', 'revPrev', 'ebitda', 'da', 'cfo', 'capex', 'int', 'tax'], 2: ['debt', 'leaseLT', 'leaseCost', 'cash', 'assets', 'eq', 're', 'rec', 'inv', 'pay'] };
  let stepNo = 0;
  const warn = (p, k) => { // likely slips, shown beside the field
    const v = num(p[k]), g = x => num(p[x]) || 0; if (Number.isNaN(v)) return 'Use digits only, for example 1250.5.'; if (v === null) return '';
    if (k === 'rev' && v <= 0) return 'Revenue should be above zero.';
    if (k === 'ebitda' && g('rev') && v > g('rev')) return 'EBITDA is higher than revenue. Check the units.';
    if (k === 'da' && v < 0) return 'Enter this as a positive number.';
    if (['capex', 'int', 'debt', 'cash', 'assets', 'leaseLT', 'leaseCost', 'rec', 'inv', 'pay'].includes(k) && v < 0) return 'Enter this as a positive number.';
    if (k === 'leaseLT' && g('debt') && v > g('debt')) return 'Leases are higher than total debt. Include leases in total debt.';
    if (k === 'cash' && g('assets') && v > g('assets')) return 'Cash is higher than total assets. Check the units.';
    if (k === 'assets' && g('debt') && g('debt') > 3 * v) return 'Debt is more than three times total assets. Check the units.';
    if (k === 'int' && g('debt') && v > 0.3 * g('debt')) return 'Interest is more than 30% of debt. Check both figures.';
    return '';
  };
  function wizard() {
    const b = S.list[S.sel]; if (!b) return; const p = b.periods[b.periods.length - 1], st = STEPS[stepNo], unit = b.cur === 'Other' ? 'your currency' : b.cur;
    $('wtitle').textContent = b.name || 'Rate a company';
    $('steps').innerHTML = STEPS.map((x, i) => `<li${i === stepNo ? ' aria-current="step"' : i < stepNo ? ' class="done"' : ''}><button data-step="${i}">${i + 1}. ${x[0]}</button></li>`).join('');
    let h = `<h2>${st[1]}</h2><p>${st[2] || `Millions of ${esc(unit)}, for the 12 months called ${esc(p.label)}. Take the figures from the annual accounts.`}</p>`;
    const q = (id, name, note, field, opt) => `<div class="q"><label for="${id}">${name}${opt ? ' <em>(optional)</em>' : ''}<small>${note}</small></label>${field}<p class="warn" id="w-${id}"></p></div>`;
    const sel = (id, list, v, none) => `<select id="${id}">${none ? `<option value="">${none}</option>` : ''}${list.map(([k, n]) => `<option value="${k}"${k === v ? ' selected' : ''}>${n}</option>`).join('')}</select>`;
    if (stepNo === 0) h += q('z-name', 'Company name', 'Any name you will recognise.', `<input id="z-name" autocomplete="off" value="${esc(b.name)}">`) + q('z-ind', 'Main industry', b.inds.length > 1 ? 'This company has several. Edit the split under Figures.' : 'Pick the one with the most revenue. You can add a split later under Figures.', sel('z-ind', Object.entries(E.SECTORS), b.inds[0][0])) + q('z-geo', 'Main region', 'Used to find similar companies.', sel('z-geo', Object.entries(E.REGIONS), b.geo[0][0])) + q('z-label', 'Period', 'Name of the financial year, for example FY2025.', `<input id="z-label" autocomplete="off" value="${esc(p.label)}">`) + q('z-cur', 'Currency of the accounts', 'Exchange rates are preset and can be changed under Figures.', sel('z-cur', Object.keys(FX).map(k => [k, k]), b.cur));
    else if (stepNo < 3) h += PART[stepNo].map(k => { const r = ROWS.find(x => x[0] === k); return q('z-' + k, r[1], r[2], `<input id="z-${k}" data-z="${k}" inputmode="decimal" autocomplete="off" value="${esc(p[k])}">`, !r[3]); }).join('');
    else h += RK.map((k, i) => q('z-' + k, ['Your own rating', 'S&amp;P', 'Moody’s', 'Fitch'][i], i ? 'Long-term issuer rating.' : 'From your own analysis or internal model.', sel('z-' + k, (k === 'mdy' ? E.MOODYS : E.SCALE).map(x => [x, x]), b[k], 'None'))).join('');
    $('wbody').innerHTML = h; $('wback').hidden = stepNo === 0; $('wnext').textContent = stepNo === 3 ? 'See the result' : 'Continue';
    const on = (id, ev, f) => { const t = $(id); if (t) t[ev] = () => { f(t.value); later(); }; };
    on('z-name', 'oninput', v => { b.name = v; }); on('z-label', 'oninput', v => { p.label = v; }); on('z-ind', 'onchange', v => { b.inds[0][0] = v; }); on('z-geo', 'onchange', v => { b.geo[0][0] = v; });
    on('z-cur', 'onchange', v => { b.cur = v; b.fx = String(FX[v]); }); RK.forEach(k => on('z-' + k, 'onchange', v => { b[k] = v; }));
    const check = k => { const w = $('w-z-' + k); if (w) { w.textContent = warn(p, k); $('z-' + k).setAttribute('aria-invalid', Number.isNaN(num(p[k]))); } };
    (PART[stepNo] || []).forEach(k => { check(k); $('z-' + k).oninput = e => { p[k] = e.target.value; PART[stepNo].forEach(check); later(); }; });
    live();
  }
  function live() {
    if (VIEW !== 'new' || !S.list[S.sel]) return; const a = R[S.sel], r = a.last.r, left = a.last.miss || [];
    $('live').innerHTML = r ? `<b>${r.rating}</b><p>Anchor so far. Likely range ${E.label(r.high)} to ${E.label(r.low)}.</p>` : `<b>–</b><p>${a.last.bad.length ? 'One figure is not a number.' : `The anchor appears here after ${left.length} more ${left.length === 1 ? 'figure' : 'figures'}.`}</p>`;
  }

  // ---------- screens ----------
  const BV = ['overview', 'drivers', 'agency', 'similar', 'stress', 'figures'], TITLE = { start: 'Start', portfolio: 'Portfolio', new: 'Rate a company', guide: 'How it works' };
  let VIEW = 'portfolio';
  function route() {
    let v = location.hash.slice(1); if (![...BV, 'portfolio', 'new', 'guide'].includes(v)) v = 'portfolio';
    if (!S.list.length && v !== 'guide') v = 'start';
    if (['drivers', 'agency', 'similar', 'stress'].includes(v) && !R[S.sel].last.r) v = 'overview';
    const moved = v !== VIEW; VIEW = v;
    document.querySelectorAll('[data-view]').forEach(x => { x.hidden = x.dataset.view !== v; }); $('bhead').hidden = !BV.includes(v);
    document.querySelectorAll('.tabs a').forEach(x => { if (x.hash === '#' + v) x.setAttribute('aria-current', 'page'); else x.removeAttribute('aria-current'); });
    document.querySelectorAll('[data-nav]').forEach(x => { if (x.dataset.nav === v) x.setAttribute('aria-current', 'page'); else x.removeAttribute('aria-current'); });
    const t = BV.includes(v) ? S.list[S.sel].name || 'Unnamed company' : TITLE[v]; $('mtitle').textContent = t; document.title = `${t} – Anchor`;
    drawer(false); side(); if (v === 'portfolio') portfolio(); if (v === 'new') wizard(); if (BV.includes(v)) detail(); if (v === 'figures') form();
    if (moved) { scrollTo(0, 0); $('msg').textContent = ''; }
  }
  const to = v => { if (location.hash === '#' + v) route(); else location.hash = v; };
  function open(i, v) { S.sel = i; keep(); ['s1', 's2', 's3'].forEach(k => { $(k).value = 0; }); to(v || 'overview'); }
  function side() {
    $('sidelist').innerHTML = S.list.map((b, i) => `<li><button data-b="${i}"${(BV.includes(VIEW) || VIEW === 'new') && i === S.sel ? ' aria-current="true"' : ''}><span>${esc(b.name || 'Unnamed company')}</span><b>${R[i].last.r ? R[i].last.r.rating : '–'}</b></button></li>`).join('');
  }
  const drawer = o => { $('side').classList.toggle('open', o); $('menu').setAttribute('aria-expanded', o); };

  // ---------- find ----------
  let hits = [], at = 0;
  function find() {
    const q = $('fq').value.trim().toLowerCase(), has = S.list[S.sel], all = [
      ...S.list.map((b, i) => [b.name || 'Unnamed company', R[i].last.r ? `Borrower, ${R[i].last.r.rating}` : 'Borrower', () => open(i)]),
      ['Portfolio', 'Page', () => to('portfolio')], ['Add a company', 'Action', () => act2('add')], ['Import CSV file', 'Action', () => act2('import')], ['Export all to CSV', 'Action', () => act2('export')], ['Download empty template', 'Action', () => act2('template')],
      ...(has ? [['What drives it', 'drivers'], ['S&P method', 'agency'], ['Similar companies', 'similar'], ['Stress test', 'stress'], ['Edit figures', 'figures']].map(([n, v]) => [n, has.name || 'Unnamed company', () => to(v)]) : []),
      ['How accurate it is', 'Guide', () => guide('g-acc')], ['Where it is weak', 'Guide', () => guide('g-weak')], ['The method', 'Guide', () => guide('g-how')],
      ...(q ? Object.keys(TERMS).map(t => [t, 'Term', () => guide('g-terms')]) : [])];
    hits = all.filter(x => (x[0] + ' ' + x[1]).toLowerCase().includes(q)).slice(0, 12); at = 0; drawHits();
  }
  function drawHits() { $('fl').innerHTML = hits.map((x, i) => `<li><button data-h="${i}"${i === at ? ' class="on"' : ''}>${esc(x[0])}<span>${esc(x[1])}</span></button></li>`).join('') || '<li><p class="hint" style="padding:10px 14px">Nothing found. Try a company name or a word such as leverage.</p></li>'; const o = $('fl').querySelector('.on'); if (o) o.scrollIntoView({ block: 'nearest' }); }
  const pick = i => { const x = hits[i]; if (x) { $('finder').close(); x[2](); } };
  const guide = id => { to('guide'); setTimeout(() => $(id).scrollIntoView(), 60); };
  $('fq').oninput = find;
  $('fq').onkeydown = e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); at = Math.max(0, Math.min(hits.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1))); drawHits(); } else if (e.key === 'Enter') { e.preventDefault(); pick(at); } };
  $('fl').onclick = e => { const b = e.target.closest('[data-h]'); if (b) pick(+b.dataset.h); };
  $('finder').onclick = e => { if (e.target === $('finder')) $('finder').close(); };
  addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if ($('finder').open) $('finder').close(); else act2('find'); } if (e.key === 'Escape') { drawer(false); hideHelp(); closeMenus(); } });

  // ---------- actions ----------
  let timer = 0, toast = 0; const later = () => { clearTimeout(timer); timer = setTimeout(go, 150); };
  function go() { clearTimeout(timer); S.sel = Math.min(S.sel, Math.max(0, S.list.length - 1)); R = S.list.map(assess); keep(); side(); if (VIEW === 'portfolio') portfolio(); if (BV.includes(VIEW)) detail(); if (VIEW === 'new') live(); }
  function say(t, undo) {
    clearTimeout(toast); $('msg').textContent = t;
    if (undo) { const b = document.createElement('button'); b.className = 'link'; b.textContent = 'Undo'; b.onclick = () => { undo(); $('msg').textContent = ''; }; $('msg').append(b); }
    toast = setTimeout(() => { $('msg').textContent = ''; }, undo ? 12000 : 6000);
  }
  const closeMenus = x => document.querySelectorAll('.menu[open]').forEach(m => { if (m !== x) m.open = false; });
  function swap(list, text) { const old = S; S = { list, sel: 0 }; go(); to('portfolio'); route(); say(text, old.list.length ? () => { S = old; go(); route(); } : null); }
  const ACT = {
    menu: () => drawer(!$('side').classList.contains('open')),
    find: () => { drawer(false); $('fq').value = ''; find(); $('finder').showModal(); },
    add: () => { S.list.push(borrower({ periods: [period('FY' + (new Date().getFullYear() - 1))] })); S.sel = S.list.length - 1; stepNo = 0; go(); to('new'); route(); $('z-name').focus(); },
    resume: () => { const i = [1, 2].find(n => PART[n].some(k => NEED.includes(k) && num(S.list[S.sel].periods[0][k]) === null)); stepNo = i || 1; to('new'); },
    back: () => { stepNo--; wizard(); scrollTo(0, 0); }, leave: () => to(S.list.length ? 'portfolio' : 'start'),
    next: () => { if (stepNo === 3) { to('overview'); return; } stepNo++; wizard(); scrollTo(0, 0); const f = $('wbody').querySelector('input,select'); if (f) f.focus({ preventScroll: true }); },
    figures: () => to('figures'), import: () => $('file').click(), sample: () => swap(sample(), 'Opened the example portfolio of six listed companies.'),
    addp: () => { const b = S.list[S.sel], y = /^(.*?)(\d{4})$/.exec(b.periods[b.periods.length - 1].label); b.periods.push(period(y ? y[1] + (+y[2] + 1) : `Period ${b.periods.length + 1}`)); go(); to('figures'); form(); say('Added a period on the right. The anchor updates once its figures are in.'); },
    rmp: () => { const b = S.list[S.sel], p = b.periods.pop(); form(); go(); say(`Removed ${p.label}.`, () => { b.periods.push(p); go(); route(); }); },
    rmb: () => { const i = S.sel, b = S.list.splice(i, 1)[0]; S.sel = 0; go(); to('portfolio'); route(); say(`Removed ${b.name || 'the company'}.`, () => { S.list.splice(i, 0, b); S.sel = i; go(); route(); }); },
    copy: async () => { const b = S.list[S.sel], r = R[S.sel].last.r; if (!r) return say('There is no anchor to copy yet.'); const t = `${b.name || 'Company'}, ${R[S.sel].last.label}: anchor ${r.rating}, likely range ${E.label(r.high)} to ${E.label(r.low)}. Net debt / EBITDA ${lev(r)}, interest cover ${cover(r)}, free cash flow / debt ${fcfd(r)}. Indicative estimate, not a credit rating.`; try { await navigator.clipboard.writeText(t); say('Summary copied.'); } catch (e) { say('Your browser blocked copying.'); } },
    export: () => { if (!S.list.length) return say('There is nothing to export yet.'); download('anchor-ratings.csv', [[...HEAD, 'anchor', 'range_from', 'range_to'], ...S.list.flatMap((b, i) => b.periods.map((p, j) => { const r = R[i].per[j].r; return [b.name, p.label, b.cur, b.fx, b.inds.map(x => x.join(':')).join('|'), b.geo.map(x => x.join(':')).join('|'), b.own, b.sp, b.mdy, b.fitch, E.SP.biz[b.biz] || '', ...KEYS.map(k => { const n = num(p[k]); return n === null || Number.isNaN(n) ? p[k] : n; }), r ? r.rating : '', r ? E.label(r.low) : '', r ? E.label(r.high) : '']; }))]); },
    template: () => { download('anchor-template.csv', [HEAD, ['Example Ltd', 'FY2025', 'USD', '1', 'software:70|media:30', 'us:60|uk:40', 'BB', '', '', '', 'Fair', ...KEYS.map(() => '')], ['Industry codes: ' + Object.keys(E.SECTORS).join(', ') + '. Region codes: ' + Object.keys(E.REGIONS).join(', ') + '. Delete this row.']]); say('Template downloaded. Use one row per company and year, oldest first.'); }
  };
  const act2 = n => ACT[n]();
  document.addEventListener('click', e => {
    const m = e.target.closest('.menu'), t = e.target.closest('[data-act],[data-b],[data-step],[data-f],[data-s],[data-to]'); if (!m || t) closeMenus();
    if (!e.target.closest('.side') && !e.target.closest('#menu')) drawer(false);
    if (!t) return; const d = t.dataset;
    if (d.act) act2(d.act); else if (d.b) open(+d.b); else if (d.step) { stepNo = +d.step; wizard(); } else if (d.f) { filter = d.f; portfolio(); } else if (d.s) { d.s.split(',').forEach((v, i) => { $('s' + (i + 1)).value = v; }); stress(); } else if (d.to) { e.preventDefault(); $(d.to).scrollIntoView(); }
  });
  const opts = l => '<option value="">None</option>' + l.map(x => `<option>${x}</option>`).join('');
  $('cur').innerHTML = Object.keys(FX).map(k => `<option>${k}</option>`).join('');
  RK.forEach(k => { $(k).innerHTML = opts(k === 'mdy' ? E.MOODYS : E.SCALE); $(k).onchange = e => { S.list[S.sel][k] = e.target.value; go(); }; });
  $('name').oninput = e => { S.list[S.sel].name = e.target.value; later(); };
  $('fx').oninput = e => { S.list[S.sel].fx = e.target.value; later(); };
  $('cur').onchange = e => { const b = S.list[S.sel]; b.cur = e.target.value; b.fx = String(FX[b.cur]); form(); go(); };
  $('biz').innerHTML = '<option value="">Choose</option>' + E.SP.biz.map((x, i) => `<option value="${i}">${i + 1}. ${x}</option>`).join('');
  $('biz').onchange = e => { S.list[S.sel].biz = e.target.value; go(); }; $('vol').onchange = e => { S.list[S.sel].vol = e.target.value; go(); };
  $('q').oninput = portfolio; $('sort').onchange = portfolio;
  $('all').onclick = () => { showAll = !showAll; detail(); };
  ['s1', 's2', 's3'].forEach(k => { $(k).oninput = stress; });
  $('file').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try { const { out, bad } = readCsv(await f.text()); swap(out, `Imported ${out.length} ${out.length === 1 ? 'company' : 'companies'}.${bad.length ? ` Skipped rows without a company name: ${bad.join(', ')}.` : ''}`); }
    catch (x) { say('That file could not be read. Start from the empty template and keep its column names.'); }
  };
  addEventListener('resize', () => { if (VIEW === 'overview' && R[S.sel] && R[S.sel].last.r) trend(S.list[S.sel], R[S.sel]); });
  addEventListener('hashchange', route);
  $('terms').innerHTML = Object.entries(TERMS).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');

  let saved = null; try { saved = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* ignore */ }
  if (saved && Array.isArray(saved.list) && saved.list.every(b => b && Array.isArray(b.periods) && b.periods.length && Array.isArray(b.inds) && b.inds.length && Array.isArray(b.geo) && b.geo.length)) S = { list: saved.list.map(borrower), sel: Math.max(0, +saved.sel || 0) };
  accuracy(); go(); route();
}
