/* Anchor rating engine. Turns reported figures into the measures the trained model uses,
   runs the model, and explains the result. No page code, so it can be tested on its own.
   Ratings are numbers: 1 = AAA, 9 = BBB, 15 = B, 20 = CC. */
(function (root) {
  const SCALE = ['AAA','AA+','AA','AA-','A+','A','A-','BBB+','BBB','BBB-','BB+','BB','BB-','B+','B','B-','CCC+','CCC','CCC-','CC'];
  const MOODYS = ['Aaa','Aa1','Aa2','Aa3','A1','A2','A3','Baa1','Baa2','Baa3','Ba1','Ba2','Ba3','B1','B2','B3','Caa1','Caa2','Caa3','Ca'];
  const M = root.MODEL, NUM = M.nums, SECT = M.sectors;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), n0 = v => +v || 0;
  const label = s => SCALE[clamp(Math.round(s), 1, 20) - 1];
  const toNum = r => { let i = SCALE.indexOf(r); if (i < 0) i = MOODYS.indexOf(r); return i < 0 ? null : i + 1; };
  const average = list => { const v = list.map(toNum).filter(Boolean); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };

  const SECTORS = {
    telecom: 'Telecom and cable', media: 'Media and entertainment', software: 'Software and IT services',
    hardware: 'Technology hardware', semis: 'Semiconductors', industrial: 'Industrials, transport and services',
    consumer: 'Consumer goods, cars and leisure', staples: 'Food, drink and household goods', retail: 'Retail and restaurants',
    health: 'Health care', materials: 'Materials, chemicals and mining', energy: 'Oil, gas and pipelines', utilities: 'Utilities'
  };
  const REGIONS = {
    us: 'United States', canada: 'Canada', germany: 'Germany', uk: 'United Kingdom', euro: 'Other Europe', japan: 'Japan', china: 'China',
    india: 'India', apac: 'Other Asia Pacific', latam: 'Latin America', gulf: 'Middle East', africa: 'Africa'
  };
  /* Measures that move together are explained as one driver. */
  const DRIVERS = [
    { id: 'size', name: 'Size', of: ['size', 'lassets'] }, { id: 'sector', name: 'Industry', of: [] },
    { id: 'growth', name: 'Revenue growth', of: ['growth'] }, { id: 'profit', name: 'Profitability', of: ['margin', 'roa'] },
    { id: 'leverage', name: 'Leverage', of: ['lev', 'gross'] }, { id: 'cover', name: 'Interest cover', of: ['cov'] },
    { id: 'cashflow', name: 'Cash flow to debt', of: ['ffo', 'fcf'] }, { id: 'capital', name: 'Balance sheet', of: ['re', 'eq', 'debtcap'] },
    { id: 'cash', name: 'Cash to debt', of: ['cash'] }, { id: 'wc', name: 'Working capital', of: ['wc'] }
  ];

  /* Equity and retained earnings are optional. A blank takes the median of rated companies. */
  const known = v => v != null && v !== '' && Number.isFinite(+v);
  const ratio = (v, assets, k) => known(v) && assets > 0 ? clamp(v / assets, -1, 1) : M.fill[k];

  /* Company in millions -> the measures, computed exactly as in training. Debt includes leases. */
  function measures(co) {
    const fx = n0(co.fx) || 1, lease = n0(co.leaseCur) + n0(co.leaseLT), leaseInt = lease * 0.05;
    const leaseCost = co.leaseCost != null && co.leaseCost !== '' ? n0(co.leaseCost) : n0(co.leaseCur) + 0.045 * lease;
    const ebitda = n0(co.ebit) + n0(co.da) + leaseCost, interest = n0(co.int) + leaseInt, debt = n0(co.debt), net = debt - n0(co.cash);
    const ffo = ebitda - interest - n0(co.tax), fcf = n0(co.cfo) - n0(co.capex), rev = n0(co.rev);
    const one = 1 / fx, d1 = Math.max(debt, one); // floor of USD 1m avoids dividing by zero
    const x = {
      size: Math.log(Math.max(rev * fx, 1) / 1000) - Math.log(M.inflation),
      growth: n0(co.revPrev) > 0 ? clamp(rev / co.revPrev - 1, -0.5, 0.5) : 0.03,
      margin: rev > 0 ? clamp(ebitda / rev, -0.3, 0.8) : 0,
      roa: co.assets > 0 ? clamp(n0(co.ebit) / co.assets, -0.2, 0.4) : 0,
      lev: ebitda > 0 ? clamp(net / ebitda, -2, 12) : 12,
      gross: ebitda > 0 ? clamp(debt / ebitda, 0, 14) : 14,
      cov: Math.log(clamp(ebitda / Math.max(interest, 0.1 * one), 0.3, 60)),
      ffo: clamp(ffo / d1, -0.2, 1.5), fcf: clamp(fcf / d1, -0.4, 1),
      cash: clamp(n0(co.cash) / d1, 0, 2),
      re: ratio(co.re, co.assets, 're'), eq: ratio(co.eq, co.assets, 'eq'),
      lassets: Math.log(Math.max(n0(co.assets) * fx, 1) / 1000) - Math.log(M.inflation),
      debtcap: known(co.eq) ? clamp(debt / (debt + Math.max(co.eq, one)), 0, 1) : M.fill.debtcap,
      wc: rev > 0 ? clamp((n0(co.rec) + n0(co.inv) - n0(co.pay)) / rev, -0.2, 0.6) : 0
    };
    // With negative cash flow, more debt would make the ratio look better. A change in debt may not do that.
    if (co.from) for (const k of ['ffo', 'fcf']) x[k] = (co.from[1] > 0 ? Math.min : Math.max)(x[k], co.from[0][k]);
    return { x, ebitda, interest, debt, net, ffo, fcf, revUsd: rev * fx };
  }

  /* The trees, blended with a sign-constrained linear model that keeps responding to debt and earnings
     beyond the range the trees have seen. v = the measures followed by one 0/1 flag per sector. */
  function run(v) {
    const L = M.linear; let sum = 0, lin = L.b;
    v.forEach((q, i) => { lin += (q - L.m[i]) / L.s[i] * L.w[i]; });
    for (const m of M.models) {
      sum += m.b;
      for (const t of m.t) { let k = t[0]; while (k.length > 1) k = v[k[0]] <= k[1] ? t[k[2]] : t[k[3]]; sum += k[0]; }
    }
    return clamp((1 - L.share) * sum / M.models.length + L.share * lin, 1, 20);
  }
  const vector = (x, sector) => [...NUM.map(k => x[k]), ...SECT.map(s => s === sector ? 1 : 0)];
  const shares = inds => { const e = Object.entries(inds || {}).filter(([k, v]) => SECT.includes(k) && v > 0), t = e.reduce((a, r) => a + r[1], 0); return t ? e.map(([k, v]) => [k, v / t]) : [['industrial', 1]]; };
  const predict = (x, inds) => shares(inds).reduce((a, [s, w]) => a + w * run(vector(x, s)), 0);

  const interp = (grid, y, p) => { if (p <= grid[0]) return y[0]; for (let i = 1; i < grid.length; i++) if (p <= grid[i]) return y[i - 1] + (y[i] - y[i - 1]) * (p - grid[i - 1]) / (grid[i] - grid[i - 1]); return y[y.length - 1]; };
  /* Rated companies with interest cover below 1.5x had a median rating of B, so the anchor is held there. */
  const HOLD = 15;
  function rate(co) {
    const m = measures(co), raw = predict(m.x, co.inds), held = m.x.cov < Math.log(1.5) && raw < HOLD, anchor = held ? HOLD : raw;
    return { ...m, raw, held, anchor, rating: label(anchor), low: Math.min(interp(M.grid, M.lo, anchor), anchor), high: Math.max(interp(M.grid, M.hi, anchor), anchor) };
  }

  /* Exact Shapley values: each driver's average effect, in notches, of moving from the median rated
     company to this one, over every order in which the drivers could be changed. They add up exactly. */
  const base = Object.fromEntries(NUM.map((k, i) => [k, M.median[i]]));
  function explain(x, inds) {
    const N = DRIVERS.length, val = new Float64Array(1 << N), parts = shares(inds), phi = new Float64Array(N), si = DRIVERS.findIndex(d => d.id === 'sector');
    for (let s = 0; s < 1 << N; s++) {
      const y = { ...base };
      DRIVERS.forEach((d, i) => { if (s >> i & 1) for (const k of d.of) y[k] = x[k]; });
      val[s] = s >> si & 1 ? parts.reduce((a, [g, w]) => a + w * run(vector(y, g)), 0) : run(vector(y, null));
    }
    const f = [1]; for (let i = 1; i <= N; i++) f[i] = f[i - 1] * i;
    for (let s = 0; s < 1 << N; s++) {
      let c = 0; for (let t = s; t; t &= t - 1) c++;
      for (let i = 0; i < N; i++) if (!(s >> i & 1)) phi[i] += f[c] * f[N - c - 1] / f[N] * (val[s | 1 << i] - val[s]);
    }
    return { start: val[0], effects: Object.fromEntries(DRIVERS.map((d, i) => [d.id, phi[i]])) };
  }

  /* Rated companies with the most similar figures. Never uses their ratings to choose them. */
  function nearest(co, list, k) {
    const me = measures(co).x, W = M.weights, mine = Object.fromEntries(shares(co.inds)), gm = co.geo || null;
    const norm = g => { const t = Object.values(g).reduce((a, b) => a + b, 0) || 1; return Object.fromEntries(Object.entries(g).map(([a, b]) => [a, b / t])); };
    return list.filter(p => p.id !== co.id).map(p => {
      const q = measures(p).x; let d = 0;
      for (const r of DRIVERS) for (const f of r.of) d += W[r.id] / r.of.length * ((q[f] - me[f]) / M.sd[NUM.indexOf(f)]) ** 2;
      d = Math.sqrt(d) + 0.6 * (1 - (mine[p.sector] || 0));
      if (gm && p.geo) { const a = norm(gm), b = norm(p.geo); d += 0.3 * (1 - Object.keys(a).reduce((s, g) => s + Math.min(a[g], b[g] || 0), 0)); }
      return { p, dist: d };
    }).sort((a, b) => a.dist - b.dist).slice(0, k || 6);
  }

  /* Change EBITDA, debt or interest rate and carry it through. Dividends do not affect the anchor. */
  function scenario(co, { ebitda = 0, debt = 0, rate: r = 0 }) {
    const e0 = n0(co.ebit) + n0(co.da), dE = Math.abs(e0) * ebitda, i0 = n0(co.int), i1 = i0 * (1 + debt) * (1 + r);
    return { ...co, ebit: n0(co.ebit) + dE, debt: n0(co.debt) * (1 + debt), int: i1, cfo: n0(co.cfo) + dE - (i1 - i0), ...(debt ? { from: [measures(co).x, debt] } : {}) };
  }
  /* Smallest single change, in 5% steps, that moves the anchor by one notch. dir -1 = better. */
  function lever(co, key, dir) {
    const now = Math.round(rate(co).anchor), better = key === 'ebitda' ? 1 : -1, sign = dir < 0 ? better : -better, end = sign < 0 ? 0.9 : 1.5;
    for (let s = 0.05; s <= end + 1e-9; s += 0.05) { const q = Math.round(rate(scenario(co, { [key]: sign * s })).anchor); if (dir < 0 ? q < now : q > now) return sign * s; }
    return null;
  }

  /* S&P-style calculation from the published Corporate Methodology (January 2024), simplified.
     The financial profile comes from the figures. The business profile is a judgement. */
  const SP = {
    biz: ['Excellent', 'Strong', 'Satisfactory', 'Fair', 'Weak', 'Vulnerable'], fin: ['Minimal', 'Modest', 'Intermediate', 'Significant', 'Aggressive', 'Highly leveraged'],
    grid: ['AAA/AA+ AA A+/A A- BBB BBB-/BB+', 'AA/AA- A+/A A-/BBB+ BBB BB+ BB', 'A/A- BBB+ BBB/BBB- BBB-/BB+ BB B+', 'BBB/BBB- BBB- BB+ BB BB- B', 'BB+ BB+ BB BB- B+ B/B-', 'BB- BB- BB-/B+ B+ B B-'].map(r => r.split(' ')),
    // lower bounds for FFO / debt in %, upper bounds for debt / EBITDA
    table: { standard: [[60, 45, 30, 20, 12], [1.5, 2, 3, 4, 5]], medial: [[50, 35, 23, 13, 9], [1.75, 2.5, 3.5, 4.5, 5.5]], low: [[35, 23, 13, 9, 6], [2, 3, 4, 5, 6]] }
  };
  function spView(co, vol) {
    const m = measures(co), [F, D] = SP.table[vol], cat = (v, t, up) => { const i = t.findIndex(x => up ? v >= x : v < x); return i < 0 ? 6 : i + 1; };
    return SP.biz.map((name, i) => {
      const debt = Math.max(0, i < 4 ? m.net : m.debt), ffo = debt > 0 ? 100 * m.ffo / debt : m.ffo > 0 ? Infinity : -Infinity, lev = m.ebitda > 0 ? debt / m.ebitda : Infinity;
      const a = cat(ffo, F, true), b = cat(lev, D, false), fin = Math.ceil((a + b) / 2), cell = SP.grid[i][fin - 1];
      return { name, ffo, lev, a, b, fin, cell, score: average(cell.split('/')) };
    });
  }

  /* Share of companies in the test whose agency rating was at least this far from the anchor. */
  function gapShare(g) { const q = M.gapQ, a = Math.abs(g); let i = 0; while (i < 20 && q[i + 1] <= a) i++; const t = i >= 20 ? 1 : (i + (a - q[i]) / ((q[i + 1] - q[i]) || 1)) / 20; return clamp(1 - t, 0, 1); }

  root.Engine = { SCALE, MOODYS, SECTORS, REGIONS, DRIVERS, label, toNum, average, measures, run, vector, predict, rate, explain, nearest, scenario, lever, gapShare, SP, spView };
})(typeof window !== 'undefined' ? window : globalThis);
