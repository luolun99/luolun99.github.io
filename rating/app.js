/* Shows the finished results in ratings.js. Nothing is estimated here. */
const $ = s => document.querySelector(s), R = RATINGS, L = n => R.scale[n - 1];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const gap = r => r.ag - r.e, notch = n => `${n} ${n === 1 ? "notch" : "notches"}`;
const X = n => 10 + (n - 1) / 19 * 340, TICKS = [1, 6, 9, 12, 15, 18];
const strip = r => `<svg viewBox="0 0 360 26" role="img" aria-label="Estimate ${L(r.e)}, likely range ${L(r.hi)} to ${L(r.lo)}, agencies ${L(r.ag)}">${TICKS.map(t => `<line x1="${X(t)}" x2="${X(t)}" y1="0" y2="26" stroke="#dde2e9"/>`).join("")}<rect x="${X(r.lo)}" y="9" width="${X(r.hi) - X(r.lo)}" height="8" fill="#b9c7d8"/><circle cx="${X(r.e)}" cy="13" r="8" fill="#14263f"/><rect x="${X(r.ag) - 4}" y="9" width="8" height="8" fill="#c9a45c" stroke="#fff" transform="rotate(45 ${X(r.ag)} 13)"/></svg>`;
const same = R.rows.filter(r => !gap(r)).length, two = R.rows.filter(r => Math.abs(gap(r)) <= 2).length;
$("#lead").textContent = `Estimates for ${R.rows.length} listed companies, made from their annual accounts alone and set beside their actual ratings from S&P, Moody’s and Fitch. ${two} of them land within two notches.`;
$("#sec").innerHTML = `<option value="">All industries</option>` + [...new Set(R.rows.map(r => r.s))].sort().map(s => `<option>${esc(s)}</option>`).join("");
$("#test").innerHTML = [
  `Tested on ${R.test.n.toLocaleString("en-US")} yearly accounts, the average miss was ${R.test.miss} notches, and ${Math.round(100 * R.test.two)}% of the estimates were within two notches.`,
  `For the ${R.rows.length} companies above, ${same} match the agency average exactly and ${two} are within two notches.`,
  `Most training companies report in the United States and have revenue above $500 million. Smaller or European companies are an extrapolation. Banks, insurers and property companies need other methods.`
].map(t => `<li>${t}</li>`).join("");

const row = r => {
  const g = gap(r), x = v => v == null ? "–" : v.toFixed(1) + "x";
  const why = (r.up.length ? `Helped most by ${r.up.join(" and ")}. ` : "") + (r.down.length ? `Held back most by ${r.down.join(" and ")}. ` : "");
  return `<details><summary><span><b>${esc(r.n)}</b></span><span class="e">${L(r.e)}</span><span class="strip">${strip(r)}</span><span class="ag">${L(r.ag)}</span><span class="gp">${g ? `${notch(Math.abs(g))} ${g > 0 ? "higher" : "lower"}` : "the same"}</span></summary>
<div class="more"><dl><dt>Likely range</dt><dd>${L(r.hi)} to ${L(r.lo)}</dd><dt>S&amp;P / Moody’s / Fitch</dt><dd>${r.r.map(a => a || "–").join(" / ")}</dd><dt>If EBITDA falls by 20%</dt><dd>${L(r.st[0])}</dd><dt>If debt rises by 20%</dt><dd>${L(r.st[1])}</dd></dl>
<dl><dt>Revenue</dt><dd>$${r.rev.toFixed(1)}bn</dd><dt>EBITDA margin</dt><dd>${Math.round(100 * r.mar)}%</dd><dt>Net debt / EBITDA</dt><dd>${r.lev != null && r.lev <= 0 ? "net cash" : x(r.lev)}</dd><dt>Interest cover</dt><dd>${r.cov >= 99 ? "over 99x" : x(r.cov)}</dd></dl>
<p>${why}<span class="note">${esc(r.s)}. Accounts: ${esc(r.fy)}.</span></p></div></details>`;
};
const axis = `<div class="head"><span>Company</span><span>Estimate</span><span class="axis"><svg viewBox="0 0 360 16" aria-hidden="true">${TICKS.map(t => `<text x="${X(t)}" y="13" text-anchor="middle">${L(t)}</text>`).join("")}</svg></span><span>Agencies</span><span>Estimate is</span></div>`;

function draw() {
  const q = $("#q").value.trim().toLowerCase(), s = $("#sec").value, by = { n: () => 0, e: (a, b) => a.e - b.e, w: (a, b) => b.e - a.e, g: (a, b) => Math.abs(gap(b)) - Math.abs(gap(a)) }[$("#sort").value];
  const l = R.rows.filter(r => r.n.toLowerCase().includes(q) && (!s || r.s === s)).sort(by);
  $("#list").innerHTML = l.length ? axis + l.map(row).join("") : "<p>No company matches. Clear the name or choose all industries.</p>";
  $("#count").textContent = `${l.length} of ${R.rows.length} companies. Select one to see the figures behind it.`;
}
["#q", "#sec", "#sort"].forEach(i => $(i).addEventListener("input", draw));
draw();
