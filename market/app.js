/* Reads MARKET from data.js. No figures are typed here. */
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const bn = v => "€" + Math.round(v) + "bn", pc = (v, d = 1) => (v * 100).toFixed(d).replace("-", "−") + "%";
const cagr = (a, b, n) => Math.pow(b / a, 1 / n) - 1;
let scen = "base";
const M = MARKET, last = M.years.length - 1;

$("#lead").textContent = `About ${bn(M.base[0])} in 2024, growing to about ${bn(M.base[last])} by 2030 in the base case. Built only from public data. The size could be well above or below that, and this page shows why.`;

function chart() {
  const W = 900, H = 340, l = 44, r = 70, t = 20, b = 34, x0 = 2010, x1 = 2030, top = 700;
  const X = y => l + (y - x0) / (x1 - x0) * (W - l - r), Y = v => H - b - v / top * (H - t - b);
  const path = (ys, vs) => ys.map((y, i) => (i ? "L" : "M") + X(y).toFixed(1) + " " + Y(vs[i]).toFixed(1)).join("");
  let s = "";
  for (let v = 0; v <= top; v += 100) s += `<line x1="${l}" x2="${W - r}" y1="${Y(v)}" y2="${Y(v)}" stroke="#dde2e9"/>` + (v % 200 ? "" : `<text x="${l - 8}" y="${Y(v) + 4}" text-anchor="end">${v}</text>`);
  for (let y = 2010; y <= 2030; y += 5) s += `<text x="${X(y)}" y="${H - 8}" text-anchor="middle">${y}</text>`;
  s += `<path d="${path(M.histYears, M.hist)}" fill="none" stroke="#14263f" stroke-width="2.5"/>`;
  for (const k of ["low", "base", "high"]) s += `<path d="${path(M.years, M[k])}" fill="none" stroke="${k === scen ? "#9a7428" : "#b7c1ce"}" stroke-width="${k === scen ? 3.5 : 1.5}" stroke-dasharray="${k === scen ? "" : "5 4"}"/>`;
  s += `<text class="val" x="${X(2030) + 8}" y="${Y(M[scen][last]) + 4}">${Math.round(M[scen][last])}</text><text class="val" x="${X(2024) - 6}" y="${Y(M.base[0]) - 10}" text-anchor="end">${Math.round(M.base[0])}</text>`;
  const el = $("#chart"); el.setAttribute("viewBox", `0 0 ${W} ${H}`); el.setAttribute("aria-label", `Market size from 2010 to 2030, reaching ${bn(M[scen][last])} in the ${scen} case`); el.innerHTML = s;
  $("#says").textContent = `${scen[0].toUpperCase() + scen.slice(1)} case: ${bn(M[scen][0])} in 2024 to ${bn(M[scen][last])} in 2030, or ${pc(cagr(M[scen][0], M[scen][last], 6))} a year. From 2010 to 2024 it grew ${pc(cagr(M.hist[0], M.hist[14], 14))} a year.`;
  $$("[data-s]").forEach(b => b.setAttribute("aria-pressed", b.dataset.s === scen));
}

$("#size").innerHTML = [["What customers buy", "buyer"], ["What suppliers sell", "supplier"], ["Average, used here", "used"]].map(([n, k]) => {
  const [a, m, z] = M.size[k], p = v => v / 700 * 100;
  return `<div class="bar"><span>${n}</span><div class="track"><i style="left:${p(a)}%;width:${p(z - a)}%"></i><b style="left:${p(m)}%"></b></div><span><strong>${bn(m)}</strong> (${Math.round(a)} to ${Math.round(z)})</span></div>`;
}).join("");

$("#checks").innerHTML = [
  `Large suppliers grew much more slowly. Those reporting in euros moved ${pc(M.eurGrowth)} in 2025, or ${pc(M.eurGrowthExAtos)} without Atos, while the base case has the market up ${pc(M.base[1] / M.base[0] - 1)}. Either smaller and offshore firms are taking share, or the base case is too high.`,
  `Gartner’s latest 2025 figure converts to about ${bn(M.gartner.y2025)}. Ours is ${pc(M.gartner.over, 0)} higher, and the two do not count exactly the same things.`,
  `In past tests the growth equation missed the actual size by ${pc(M.miss.one)} after one year and ${pc(M.miss.two)} after two. A simple three-year average missed by ${pc(M.miss.simpleOne)} and ${pc(M.miss.simpleTwo)}, so the advantage is small.`
].map(x => `<li>${x}</li>`).join("");

const nordic = ["Sweden", "Denmark", "Finland", "Norway"];
const ticks = (id, list, on) => $("#" + id).innerHTML = list.map(([n, v], k) => `<label><input type="checkbox" data-k="${k}" ${on(n) ? "checked" : ""}>${n}<span>${pc(v)}</span></label>`).join("");
ticks("c", M.countries, n => nordic.includes(n)); ticks("i", M.industries, () => true);
$("#co").innerHTML = M.suppliers.map((s, k) => `<option value="${k}" ${s.n === "Tieto" ? "selected" : ""}>${s.n}</option>`).join("");

function company() {
  const s = M.suppliers[$("#co").value], sum = (id, L) => $$(`#${id} input:checked`).reduce((a, e) => a + L[e.dataset.k][1], 0);
  const part = Math.min(1, sum("c", M.countries)) * Math.min(1, sum("i", M.industries));
  const now = M[scen][1] * part, then = M[scen][last] * part, share = now ? s.r / 1000 / now : 0;
  const f = v => "€" + v.toFixed(1) + "bn";
  $("#out").innerHTML = part ? `<div><b>${f(now)}</b>addressable market 2025</div><div><b>${f(then)}</b>addressable market 2030</div><div><b>${share > 1 ? "over 100%" : pc(share)}</b>share held by ${s.n} (€${(s.r / 1000).toFixed(1)}bn in Europe)</div>` : `<div>Tick at least one country and one industry.</div>`;
  $("#conote").innerHTML = `Revenue figure: ${s.q.toLowerCase()}. ${s.t}. <a href="${s.u}">Source</a>. ` + (share > 1 ? "The share is over 100% because the company earns money in countries that are not ticked. " : "") + "The share is only meaningful when every country the company sells in is ticked. Assumes each industry weighs the same in every country.";
}
document.addEventListener("click", e => {
  const d = e.target.dataset;
  if (d.s) { scen = d.s; chart(); company(); }
  for (const [k, v] of [["all", true], ["none", false]]) if (d[k]) { $$(`#${d[k]} input`).forEach(x => x.checked = v); company(); }
});
document.addEventListener("change", company);
chart(); company();
