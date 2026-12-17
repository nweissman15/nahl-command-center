{
// ============ helpers ============
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const f1 = x => x == null || isNaN(x) ? '–' : (+x).toFixed(1), f2 = x => x == null || isNaN(x) ? '–' : (+x).toFixed(2);
const pc = x => x == null || isNaN(x) ? '–' : (100 * x).toFixed(1) + '%', p0 = x => x == null || isNaN(x) ? '–' : Math.round(100 * x) + '%';
const sgn = x => (x > 0 ? '+' : '') + x;
const ord = n => { n = Math.round(n); const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
const sum = (a, f) => a.reduce((t, x) => t + (f ? f(x) : x), 0);
const toast = m => { let box = document.querySelector('.toasts'); if (!box) { box = document.createElement('div'); box.className = 'toasts'; box.setAttribute('role', 'status'); document.body.append(box); } const t = document.createElement('div'); t.className = 'toast'; t.textContent = m; box.append(t); setTimeout(() => t.remove(), 2800); };
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const fmtDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };
const SYN = '<span class="tag">SYNTHETIC</span>';
// "7 goals on 78 shots"; with real data, only games where his shots were recorded count
const shotTxt = p => `${p.shotG} goals on ${p.shotS} shots${D.meta.synthetic || p.shotGp === p.gp ? '' : ` (in the ${p.shotGp} games his shots were recorded)`}`;

// ============ state ============
let D, T = {}, PL = {}, GKS = [], G = [], byP = {}, byG = {}, TT = {}, LG = {}, DIVS = [], PCT = {};
let db = null, dl = null;
const S = { shortlist: {}, lineups: {}, issues: {}, tracked: {}, feedback: {}, settings: { pilot: {} } };
const DC = { Central: '#C8102E', East: '#1D4E89', Midwest: '#0F766E', Mountain: '#B7791F', South: '#6B4FA0' };
const ui = { players: { q: '', team: '', pos: '', age: '', commit: '', sort: 'pr', dir: -1, page: 0, min: 8, view: 'ratings' }, lineup: { team: null, opp: null, out: new Set(), basis: 'added', focus: 'balanced', gfocus: null },
  scout: { pos: '', min: 15, unc: true }, myteam: 'HPI', compare: [], lines: {}, studio: { pid: null, tpl: 'points' }, tracker: { gid: null, side: 'home', per: 1, pid: null }, teamsDiv: '' };

// ============ load ============
// Two data sets: real NAHL data (data.json) for every page, and the made-up demo league (demo.json)
// only for the pages that compare today's stats with the added stats.
const DATA = {}; let MODE = null;
const DEMO_PAGES = new Set(['stats', 'scouting', 'demolines', 'tracker']);
const ALIAS = { demolines: 'lines' };
const DEMO = () => MODE === 'demo';
Promise.all(['data/nahl.json', 'demo.json'].map(f => fetch(f, { cache: 'no-cache' }).then(r => r.json()))).then(([r, d]) => { DATA.real = r; DATA.demo = d; useData('real'); route(); connect(); })
  .catch(() => { $('#view').innerHTML = '<div class="card">Could not load the league data files.</div>'; });
function useData(m) {
  if (MODE === m) return;
  MODE = m; D = DATA[m]; T = {}; PL = {}; GKS = []; G = []; byP = {}; byG = {}; TT = {}; LG = {}; DIVS = []; PCT = {};
  derive();
}

function derive() {
  D.teams.forEach(t => T[t.id] = t);
  D.players.forEach(p => { PL[p.id] = p; byP[p.id] = []; });
  GKS = D.goalies;
  G = D.games.slice().sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.id - b.id);
  G.forEach(g => byG[g.id] = []);
  // box: [gid, pid, g, a, s, ms, ab, bk, h, tk, gv, fw, fl, pim, pm]
  D.box.forEach(b => { if (byP[b[1]]) byP[b[1]].push(b); if (byG[b[0]]) byG[b[0]].push(b); });
  D.teams.forEach(t => {
    const ps = D.players.filter(p => p.team === t.id);
    const tr = k => sum(ps, p => p.tr[k] ?? 0);
    const games = G.filter(g => g.home === t.id || g.away === t.id);
    const home = games.filter(g => g.home === t.id), road = games.filter(g => g.away === t.id);
    const avgTot = a => a.length ? sum(a, g => g.hs + g.as_) / a.length : null;
    TT[t.id] = { gp: t.gp, gfpg: t.gf / t.gp, gapg: t.ga / t.gp, sfpg: t.sf / t.gp, sapg: t.sa / t.gp, sfp: t.sf / (t.sf + t.sa),
      ppg: sum(ps, p => p.ppg) / t.gp, shg: sum(ps, p => p.shg) / t.gp, fo: tr('fw') / (tr('fw') + tr('fl')), bk: tr('bk') / t.gp, h: tr('h') / t.gp,
      tk: tr('tk') / t.gp, gv: tr('gv') / t.gp, att: (tr('s') + tr('ms') + tr('ab')) / t.gp, ptsp: t.pts / (2 * t.gp), gd: t.gf - t.ga,
      games, homeShotsRec: home.length ? home.filter(g => g.shotsRec).length / home.length : null, homeOnice: home.length ? home.filter(g => g.oniceRec).length / home.length : null,
      rinkBias: avgTot(home) && avgTot(road) ? avgTot(home) / avgTot(road) : null, homeN: home.length };
  });
  const keys = ['gfpg', 'gapg', 'sfpg', 'sapg', 'sfp', 'ppg', 'fo', 'bk', 'h', 'ptsp'];
  keys.forEach(k => LG[k] = sum(D.teams, t => TT[t.id][k]) / D.teams.length);
  DIVS = [...new Set(D.teams.map(t => t.div))];
  // per-game player rates and percentiles within position (8+ GP)
  D.players.forEach(p => {
    const g = Math.max(p.gp, 1), t = p.tr;
    p.r = { g: p.g / g, a: p.a / g, pts: p.pts / g, pim: p.pim / g, pm: p.pmGp ? p.pm / p.pmGp : null, s: D.meta.synthetic ? t.s / g : (p.sOffGp >= 3 ? p.sOff / p.sOffGp : null) };
    p.shotG = D.meta.synthetic ? p.g : p.gOff; p.shotS = D.meta.synthetic ? t.s : p.sOff; p.shotGp = D.meta.synthetic ? p.gp : p.sOffGp;
    if (t.bk != null) Object.assign(p.r, { att: (t.s + t.ms + t.ab) / g, bk: t.bk / g, h: t.h / g, tk: t.tk / g, gv: t.gv / g, fo: t.fw + t.fl >= 50 ? t.fw / (t.fw + t.fl) : null });
  });
  const shp = {}; ['F', 'D'].forEach(pos => { const ps = D.players.filter(p => p.pos === pos); shp[pos] = sum(ps, p => p.shotG) / Math.max(1, sum(ps, p => p.shotS)); });
  LG.shp = shp;
  D.players.forEach(p => { p.xg = p.shotS * shp[p.pos]; p.gax = p.shotG - p.xg; p.delta = p.full && p.nahl ? p.full.rating - p.nahl.rating : null; });
  ['F', 'D'].forEach(pos => {
    const ps = D.players.filter(p => p.pos === pos && p.gp >= 8);
    PCT[pos] = {};
    Object.keys(ps[0].r).forEach(k => { PCT[pos][k] = ps.map(p => p.r[k]).filter(v => v != null).sort((a, b) => a - b); });
  });
  if (MODE !== 'real') return;
  if (!T[ui.myteam]) ui.myteam = standings()[0].id;
  try { const s = localStorage.getItem('mcc-team'); if (s && T[s]) ui.myteam = s; } catch (e) {}
  const ms = $('#myteamsel'); if (ms) { ms.innerHTML = D.teams.slice().sort((a, b) => a.name < b.name ? -1 : 1).map(t => `<option value="${t.id}" ${t.id === ui.myteam ? 'selected' : ''}>${esc(t.name)}</option>`).join(''); ms.onchange = () => { ui.myteam = ms.value; try { localStorage.setItem('mcc-team', ms.value); } catch (e) {} ui.lineup.team = ms.value; ui.lineup.out = new Set(); route(); }; }
}
const pctile = (p, k) => { const a = PCT[p.pos]?.[k], v = p.r[k]; if (!a || v == null) return null; let lo = 0; while (lo < a.length && a[lo] < v) lo++; return Math.round(100 * lo / a.length); };
const fr = v => v == null ? '–' : (DEMO() && Number.isInteger(v) ? String(v) : (+v).toFixed(1));
const prospect = p => p.nahl?.prospect ?? null;
const rating = (p, k) => p[k || (MODE === 'demo' ? 'full' : 'nahl')]?.rating ?? null;
const pname = p => `${esc(p.name)}`;
const plink = p => `<a href="#player-${p.id}">${esc(p.name)}</a>`;
const tlink = id => `<a href="#team-${id.toLowerCase()}">${esc(T[id].name)}</a>`;
const roster = id => D.players.filter(p => p.team === id);
const record = t => `${t.w}-${t.l}-${t.otl}`;
function standings(div) { return D.teams.filter(t => !div || t.div === div).sort((a, b) => b.pts - a.pts || a.gp - b.gp || (b.gf - b.ga) - (a.gf - a.ga)); }
function rank(id, k, asc) { const a = D.teams.slice().sort((x, y) => asc ? TT[x.id][k] - TT[y.id][k] : TT[y.id][k] - TT[x.id][k]); return a.findIndex(t => t.id === id) + 1; }

// ============ storage (db when available, else this browser only) ============
async function connect() {
  try { db = typeof claude === 'undefined' ? null : await claude.use('db'); } catch (e) { db = null; }
  try { dl = typeof claude === 'undefined' ? null : await claude.use('downloads'); } catch (e) { dl = null; }
  if (!db) { try { const s = JSON.parse(localStorage.getItem('mcc') || '{}'); Object.assign(S, s); } catch (e) {} rerender(); return; }
  ['shortlist', 'lineups', 'issues', 'tracked', 'feedback'].forEach(c => {
    try { db.collection(c).onSnapshot(snap => { const o = {}; snap.docs.forEach(d => o[d.id] = d.data()); S[c] = o; rerender(); }, () => {}); } catch (e) {}
  });
  try { db.collection('settings').onSnapshot(snap => { const o = { pilot: {} }; snap.docs.forEach(d => o[d.id] = d.data()); S.settings = o; rerender(); }, () => {}); } catch (e) {}
  rerender();
}
const queue = {}; // one write at a time per doc
async function save(coll, id, data) {
  S[coll][id] = data;
  if (!db) { try { localStorage.setItem('mcc', JSON.stringify(S)); } catch (e) {} return true; }
  const key = coll + '/' + id; queue[key] = (queue[key] || Promise.resolve()).then(() => db.doc(key).set(data)).catch(() => toast('Could not save. Check that you are signed in with edit access.'));
  return queue[key];
}
async function remove(coll, id) {
  delete S[coll][id];
  if (!db) { try { localStorage.setItem('mcc', JSON.stringify(S)); } catch (e) {} rerender(); return; }
  try { await db.doc(coll + '/' + id).delete(); } catch (e) { toast('Could not delete.'); }
}
async function download(filename, text, type) {
  const blob = text instanceof Blob ? text : new Blob([text], { type: type || 'text/plain' });
  if (!dl) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); return; }
  try { await dl.save({ filename, data: blob }); } catch (e) { toast('Download was cancelled.'); }
}
const storeNote = () => db ? 'Saved for everyone with access to this page.' : 'Saved in this browser only.';

// ============ router ============
const VIEWS = {};
let cur = '';
function route() {
  if (!D) return;
  const h = (location.hash || '#overview').slice(1);
  cur = h;
  let base = h.split('-')[0];
  const arg = h.slice(base.length + 1);
  if (base === 'player') useData(DATA.real.players.some(p => p.id === +arg) ? 'real' : 'demo');
  else if (base === 'team') useData(DATA.real.teams.some(t => t.id === arg.toUpperCase()) ? 'real' : 'demo');
  else useData(DEMO_PAGES.has(base) ? 'demo' : 'real');
  const pill = $('#datapill'); if (pill) pill.textContent = DEMO() ? '● Demo league · made-up teams and stats' : `● NAHL data through ${fmtDate(D.meta.dataDate)}`;
  document.body.classList.toggle('demo', DEMO());
  document.querySelectorAll('.side a').forEach(a => a.classList.toggle('on', a.dataset.r === base || a.dataset.r === h || (base === 'team' && a.dataset.r === (h.slice(5).toUpperCase() === ui.myteam ? 'myteam' : 'teams')) || (base === 'player' && a.dataset.r === 'players')));
  if (base === 'myteam') { location.replace('#team-' + ui.myteam.toLowerCase()); return; }
  const vb = ALIAS[base] || base, v = VIEWS[vb] || VIEWS.overview;
  $('#view').innerHTML = (DEMO() ? demoBanner() : '') + v(arg);
  $('#crumb').innerHTML = 'NAHL / <b>' + esc(CRUMB[base] ? CRUMB[base](h.slice(base.length + 1)) : 'Overview') + '</b>';
  after[vb]?.(arg);
  $('#side').classList.remove('open');
  const open = Object.values(S.issues).filter(i => i.status !== 'Fixed').length, nb = $('#nbadge'); nb.hidden = !open; nb.textContent = open;
  if (!rerender.silent) window.scrollTo(0, 0);
  tourSync();
}
function rerender() {
  if (!D) return;
  const a = document.activeElement;
  if (a && $('#view').contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && a.type !== 'checkbox') return;
  rerender.silent = true; const y = window.scrollY; route(); window.scrollTo(0, y); rerender.silent = false;
}
window.addEventListener('hashchange', route);
const after = {};
function go(h) { if (location.hash === '#' + h) route(); else location.hash = h; }

// ============ shared pieces ============
const CRUMB = { overview: () => 'Overview', division: d => (d[0] || '').toUpperCase() + d.slice(1) + ' division', teams: () => 'Teams', team: id => T[(id || '').toUpperCase()]?.name || 'Team',
  players: () => 'Players and ratings', player: id => PL[+id]?.name || 'Player', scouting: () => 'Scouting', lineup: () => 'Lineups and matchups', quality: () => 'Data quality',
  studio: () => 'Marketing studio', tracker: () => 'Tracker app', metrics: () => 'Metric dictionary', setup: () => 'Setup and rollout' };
const kpi = (k, v, n, cls = '') => `<div class="card kpi"><div class="k">${k}</div><div class="v ${cls}">${v}</div><div class="n">${n || ''}</div></div>`;
const title = (h, lead) => `<h1>${h}</h1><p class="lead">${lead}</p>`;
const sec = (h, p = '', right = '') => `<div class="sec row sp" style="align-items:flex-end"><div><h2>${h}</h2>${p ? `<p>${p}</p>` : ''}</div>${right ? `<div class="row">${right}</div>` : ''}</div>`;
const meter = (w, c) => `<div class="meter"><i style="width:${Math.max(1, Math.min(100, w))}%;${c ? 'background:' + c : ''}"></i></div>`;
const kvs = rows => `<dl class="kv">${rows.filter(Boolean).map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`;
function ratingCell(p) { const n = rating(p, 'nahl'), f = rating(p); if (!DEMO()) return n == null ? '<span class="muted">–</span>' : `<b>${fr(n)}</b>`; return n == null ? '<span class="muted">–</span>' : `<span class="muted">${n}</span> → <b class="${f - n >= 15 ? 'blue' : ''}">${f}</b>`; }
function statusOf(p) {
  const out = [];
  if (p.commit) out.push(`<span class="tag t-good">${esc(p.commit)}</span>`);
  if (p.delta >= 20) out.push('<span class="tag t-vio">Hidden value</span>');
  if (p.gax >= 3) out.push('<span class="tag t-org">Running hot</span>');
  if (p.gax <= -3) out.push('<span class="tag t-blue">Due to heat up</span>');
  return out.join(' ');
}
const divTeams = d => D.teams.filter(t => t.div === d);

// ============ DIVISION ============
VIEWS.division = name => {
  const d = DIVS.find(x => x.toLowerCase() === name); if (!d) return '<div class="card">Division not found.</div>';
  const st = standings(d), ps = D.players.filter(p => T[p.team].div === d && p.gp >= 8);
  const top = ps.slice().sort((a, b) => b.pts - a.pts).slice(0, 5);
  const lead = (lab, k, fm) => { const p = ps.filter(x => x.r[k] != null).sort((a, b) => b.r[k] - a.r[k])[0]; return [lab, `${plink(p)} · ${esc(p.team)} · <b>${fm(p.r[k])}</b>`]; };
  return title(`${esc(d)} division`, `${st.length} teams. 2 points for a win, 1 for an overtime or shootout loss.`) +
  `<div class="card scroll"><table><thead><tr><th>Team</th><th>GP</th><th>Record</th><th>PTS</th><th>GD</th><th>Shot share</th><th>Shots recorded</th></tr></thead><tbody>
  ${st.map((t, i) => `<tr><td><span class="muted">${i + 1}</span>&nbsp; ${tlink(t.id)}</td><td>${t.gp}</td><td>${record(t)}</td><td><b>${t.pts}</b></td><td>${sgn(t.gf - t.ga)}</td><td>${p0(TT[t.id].sfp)}</td><td class="${TT[t.id].homeShotsRec < .6 ? 'org' : ''}">${p0(TT[t.id].homeShotsRec)}</td></tr>`).join('')}</tbody></table></div>
  <div class="grid g2" style="margin-top:18px"><div class="card"><h3>Scoring leaders</h3><table><thead><tr><th>Player</th><th>GP</th><th>G</th><th>A</th><th>PTS</th></tr></thead><tbody>${top.map(p => `<tr><td>${plink(p)} <span class="muted small">${esc(p.team)}</span></td><td>${p.gp}</td><td>${p.g}</td><td>${p.a}</td><td><b>${p.pts}</b></td></tr>`).join('')}</tbody></table></div>
  <div class="card"><h3 style="margin-bottom:12px">${DEMO() ? 'Added-stat leaders, per game' : 'Leaders, per game'}</h3>${kvs(DEMO() ? [lead('Shots on goal', 's', f2), lead('Shot attempts', 'att', f2), lead('Faceoff %', 'fo', pc), lead('Blocked shots', 'bk', f2), lead('Hits', 'h', f2)] : [lead('Goals', 'g', f2), lead('Points', 'pts', f2), lead('Shots on goal', 's', f2), lead('Plus/minus', 'pm', f2)])}</div></div>`;
};

// ============ TEAMS ============
VIEWS.teams = () => title('Standings', 'Every team\'s record, shot share and how complete its stats are. Click a team for its full page.') +
  `<div class="row" style="margin-bottom:14px">${['', ...DIVS].map(d => `<button class="btn ${ui.teamsDiv === d ? 'pri' : ''}" data-div="${d}">${d || 'All divisions'}</button>`).join('')}</div>
  <div class="card scroll"><table><thead><tr><th>Team</th><th>Division</th><th>Record</th><th>PTS</th><th>Goals for/against</th><th>Shot share</th>${DEMO() ? '<th>Faceoff %</th>' : '<th>Streak</th>'}<th>Shots recorded</th></tr></thead><tbody>
  ${standings(ui.teamsDiv).map(t => { const x = TT[t.id]; return `<tr><td>${tlink(t.id)}</td><td><span class="row" style="gap:6px;justify-content:flex-end"><span class="dot" style="background:${DC[t.div]}"></span>${esc(t.div)}</span></td><td>${record(t)}</td><td><b>${t.pts}</b></td><td>${t.gf} / ${t.ga}</td><td>${p0(x.sfp)}</td><td>${DEMO() ? pc(x.fo) : esc(t.streak || '')}</td><td class="${x.homeShotsRec < .6 ? 'org' : ''}">${p0(x.homeShotsRec)}</td></tr>`; }).join('')}</tbody></table></div>
  <p class="small muted">${DEMO() ? 'Faceoff % is an added stat. ' : ''}Shots recorded = share of the team's home games where player shots add up to the official team total.</p>`;
after.teams = () => document.querySelectorAll('[data-div]').forEach(b => b.onclick = () => { ui.teamsDiv = b.dataset.div; route(); });

VIEWS.team = id => {
  const t = T[(id || '').toUpperCase()]; if (!t) return '<div class="card">Team not found.</div>';
  const x = TT[t.id], ro = roster(t.id).sort((a, b) => (rating(b) ?? -1) - (rating(a) ?? -1));
  const divs = divTeams(t.div), dv = k => sum(divs, z => TT[z.id][k]) / divs.length;
  const pos = standings(t.div).findIndex(z => z.id === t.id) + 1;
  const last = x.games.slice(-10);
  const res = g => { const home = g.home === t.id, gf = home ? g.hg : g.ag, ga = home ? g.ag : g.hg, sf = home ? g.hs : g.as_, sa = home ? g.as_ : g.hs; return { r: gf > ga ? 'W' : (g.ot ? 'OTL' : 'L'), s: `${gf}-${ga}`, sh: sf / (sf + sa), opp: home ? g.away : g.home }; };
  const hot = ro.filter(p => p.gax >= 3).sort((a, b) => b.gax - a.gax)[0], cold = ro.filter(p => p.gax <= -3).sort((a, b) => a.gax - b.gax)[0], hid = ro.filter(p => p.delta != null).sort((a, b) => b.delta - a.delta)[0];
  const cmp = [['Goals for', 'gfpg', f2], ['Goals against', 'gapg', f2, 1], ['Shots on goal', 'sfpg', f1], ['Shots against', 'sapg', f1, 1], ['Power-play goals', 'ppg', f2], ...(DEMO() ? [['Faceoff % (added)', 'fo', pc], ['Blocked shots (added)', 'bk', f1], ['Hits (added)', 'h', f1]] : [['Shorthanded goals', 'shg', f2]])];
  const OL = DEMO() ? null : optimize(t.id, new Set(), 'today', 'balanced');
  const lines = DEMO() ? [0, 1, 2, 3].map(l => ro.filter(p => p.pos === 'F' && p.line === l)).filter(a => a.length) : OL.lines.map(l => l.filter(Boolean).map(q => q.p));
  const pairs = DEMO() ? [0, 1, 2].map(l => ro.filter(p => p.pos === 'D' && p.line === l)).filter(a => a.length) : OL.pairs.map(l => l.filter(Boolean).map(q => q.p));
  const gk = GKS.filter(g => g.team === t.id);
  const read = (c, lab, txt) => `<div class="card ent" style="--c:${c}"><span class="tag" style="align-self:flex-start">${lab}</span><div>${txt}</div></div>`;
  return `<div class="row" style="gap:10px;margin-bottom:6px"><span class="dot" style="background:${DC[t.div]}"></span><span class="muted small">${esc(t.div)} division · ${ord(pos)} place</span></div>` +
  title(esc(t.name), `${record(t)} · ${t.pts} points in ${t.gp} games. `) + (DEMO() ? '' : `<div style="margin:-8px 0 20px">${teamSel(t.id, 'Switch team')}</div>`) +
  `<div class="grid g4">${kpi('Points %', x.ptsp.toFixed(3).replace(/^0/, ''), `${ord(rank(t.id, 'ptsp'))} in the league`)}${kpi('Goal differential', sgn(x.gd), `${t.gf} for · ${t.ga} against`, x.gd >= 0 ? 'blue' : 'org')}${kpi('Shot share', p0(x.sfp), `${ord(rank(t.id, 'sfp'))} of ${D.teams.length}`)}${DEMO() ? kpi('Faceoff %', pc(x.fo), `added stat · ${ord(rank(t.id, 'fo'))} of ${D.teams.length}`) : kpi('Power-play goals', f2(x.ppg), `per game · ${ord(rank(t.id, 'ppg'))} of ${D.teams.length}`)}</div>
  ${decisions(t)}${sec('Trends')}<div class="grid g3">${hot ? read('var(--orgbar,#D9661F)', 'Likely to cool off', `${plink(hot)} has ${shotTxt(hot)}. From those shots you\'d expect about ${Math.round(hot.xg)}.`) : ''}${cold ? read('#1D4E89', 'Due to heat up', `${plink(cold)} has ${shotTxt(cold)}. From those shots you\'d expect about ${Math.round(cold.xg)}.`) : ''}${hid && hid.delta > 0 ? read('#5E4B8B', 'Hidden value', `${plink(hid)} rates ${rating(hid)} with the added stats, ${rating(hid, 'nahl')} without them.`) : ''}</div>
  ${sec('Recent form')}<div class="grid g2" style="align-items:start"><div class="card"><h3>Last ${last.length} games</h3><p class="small muted" style="margin:2px 0 16px">Each bar is our share of shots on goal that game. Dashed line = 50%.</p>
  <div style="display:grid;grid-template-columns:repeat(10,minmax(0,1fr));gap:8px;align-items:end;height:120px;border-bottom:1px solid var(--line);position:relative"><div style="position:absolute;left:0;right:0;bottom:60px;border-top:1px dashed var(--mut);opacity:.5"></div>${last.map(g => { const r = res(g); return `<div title="${esc(r.s)} vs ${esc(r.opp)}" style="height:${Math.round(r.sh * 120)}px;background:${r.sh >= .5 ? 'var(--blue)' : 'var(--line)'};border-radius:5px 5px 0 0"></div>`; }).join('')}</div>
  <div style="display:grid;grid-template-columns:repeat(10,minmax(0,1fr));gap:8px;text-align:center;font-size:12px;margin-top:8px">${last.map(g => { const r = res(g); return `<div><b class="${r.r === 'W' ? 'blue' : 'org'}">${r.r}</b><br>${r.s}</div>`; }).join('')}</div></div>
  <div class="card scroll"><h3>Per game vs the division and league</h3><table style="margin-top:8px"><thead><tr><th></th><th>${esc(t.city)}</th><th>${esc(t.div)}</th><th>League</th><th>Rank</th></tr></thead><tbody>${cmp.map(([l, k, fm, asc]) => { const r = rank(t.id, k, asc); return `<tr><td>${l}</td><td><b>${fm(x[k])}</b></td><td class="muted">${fm(dv(k))}</td><td class="muted">${fm(sum(D.teams, z => TT[z.id][k]) / D.teams.length)}</td><td class="${r <= 10 ? 'blue' : r >= 27 ? 'org' : ''}">${ord(r)}</td></tr>`; }).join('')}</tbody></table></div></div>
  ${sec('Roster', DEMO() ? 'Ratings are 0–100 against players at the same position. First number uses today\'s stats, second adds the new ones.' : 'Ratings are 0–100 against players at the same position, from the stats the NAHL keeps today. Players need 8 games.', `<a class="btn" href="#lines" id="tolineup">Optimize lines</a>`)}
  <div class="card scroll"><table class="stack"><thead><tr><th>Player</th><th>Pos</th><th>GP</th><th>G-A-PTS</th><th>Shots/GP</th><th>Rating</th><th class="l">Status</th></tr></thead><tbody>
  ${ro.map(p => `<tr><td>${plink(p)} <span class="muted small">#${p.no}</span></td><td>${p.role}</td><td>${p.gp}</td><td>${p.g}-${p.a}-<b>${p.pts}</b></td><td>${f1(p.r.s)}</td><td>${ratingCell(p)}</td><td class="l">${statusOf(p)}</td></tr>`).join('')}</tbody></table></div>
  ${sec('Lines, goalies and data')}<div class="grid g3"><div class="card"><h3 style="margin-bottom:10px">${DEMO() ? 'Lines and pairs' : 'Suggested lines'}</h3>${DEMO() ? '' : '<p class="small muted" style="margin:0 0 8px">The NAHL doesn\'t publish line combinations, so these come from the Lineup Optimizer.</p>'}${kvs([...lines.map((a, i) => [`Line ${i + 1}`, a.map(p => esc(p.name.split(' ').slice(1).join(' ') || p.name)).join(' · ')]), ...pairs.map((a, i) => [`Pair ${i + 1}`, a.map(p => esc(p.name.split(' ').slice(1).join(' ') || p.name)).join(' · ')])])}</div>
  <div class="card"><h3 style="margin-bottom:10px">Goalies</h3>${kvs(gk.map(g => [`#${g.no} ${esc(g.name.split(' ')[1])}`, `${g.gp} GP · ${g.sv == null ? '–' : g.sv.toFixed(3).replace(/^0/, '')} SV% · ${f2(g.gaa)} GAA`]))}</div>
  <div class="card"><h3 style="margin-bottom:10px">Data at this rink</h3>${kvs([['Player shots', p0(x.homeShotsRec) + ' of home games'], ['On-ice players', p0(x.homeOnice) + ' of home games'], ...(DEMO() ? [['Tracker accuracy', pc(t.trackerAcc)]] : []), ['Shots counted, home vs road', f2(x.rinkBias)], ...(DEMO() ? [['College commits', ro.filter(p => p.commit).length]] : [['Roster', `${ro.length} skaters · ${ro.filter(p => p.age != null && p.age <= 18).length} aged 18 or younger`]])])}</div></div>`;
};
after.team = id => { bindTeamSel(true); const e = $('#tolineup'); if (e) e.onclick = () => { ui.lineup.team = (id || '').toUpperCase(); ui.lineup.out = new Set(); }; };

VIEWS.player = id => {
  const p = PL[+id]; if (!p) return '<div class="card">Player not found.</div>';
  const t = T[p.team], n = p.nahl, f = DEMO() ? p.full : p.nahl, inList = !!S.shortlist[p.id];
  const stats = [['Goals', 'g', f2, 0], ['Assists', 'a', f2, 0], ['Points', 'pts', f2, 0], ['Penalty minutes', 'pim', f2, 0], ['Plus/minus', 'pm', f2, 0], ['Shots on goal', 's', f2, DEMO() ? 1 : 0], ...(DEMO() ? [['Shot attempts', 'att', f2, 1], ['Blocked shots', 'bk', f2, 1], ['Hits', 'h', f2, 1], ['Takeaways', 'tk', f2, 1], ['Giveaways (fewer is better)', 'gv', f2, 1], ['Faceoff %', 'fo', pc, 1]] : [])];
  const RK = DEMO() ? 'full' : 'nahl', other = k => DEMO() ? Math.abs(k.r.bk - p.r.bk) : Math.abs(k.r.s - p.r.s);
  const comps = f ? D.players.filter(q => q.id !== p.id && q.pos === p.pos && q[RK]).sort((a, b) => Math.abs(a[RK].rating - f.rating) + 3 * Math.abs(a.r.pts - p.r.pts) + other(a) - (Math.abs(b[RK].rating - f.rating) + 3 * Math.abs(b.r.pts - p.r.pts) + other(b))).slice(0, 3) : [];
  const gm = Object.fromEntries(G.map(g => [g.id, g])), log = byP[p.id].filter(b => gm[b[0]]).sort((a, b) => gm[b[0]].date.localeCompare(gm[a[0]].date) || b[0] - a[0]).slice(0, 8);
  const part = (lab, a, b) => !DEMO() ? `<div style="margin-bottom:16px"><div class="row sp small"><b>${lab}</b><b>${b == null ? '–' : ord(b)}</b></div><div style="margin-top:6px">${meter(b ?? 0)}</div></div>` : `<div style="margin-bottom:16px"><div class="row sp small"><b>${lab}</b><span class="muted">${a == null ? '–' : ord(a)} → <b style="color:var(--ink)">${b == null ? '–' : ord(b)}</b></span></div><div style="margin-top:6px">${meter(a ?? 0, 'var(--line)')}</div><div style="margin-top:4px">${meter(b ?? 0)}</div></div>`;
  return `<div class="row" style="gap:10px;margin-bottom:6px"><span class="dot" style="background:${DC[t.div]}"></span><span class="muted small">${tlink(p.team)} · #${p.no} · ${({ D: 'Defense', C: 'Center', W: 'Wing', F: 'Forward' })[p.role] || p.role} · age ${p.age}</span></div>` +
  title(esc(p.name), `${p.gp} games · ${p.g} goals, ${p.a} assists, ${p.pts} points. ${statusOf(p)}`) +
  `<div class="grid g3">${DEMO() ? kpi('Rating, today\'s stats', n?.rating ?? '–', 'stats the NAHL records today') + kpi('Rating, with added stats', f?.rating ?? '–', 'model trained on NHL data', 'blue') + kpi('Gain from added stats', p.delta == null ? '–' : sgn(p.delta), 'points of rating', p.delta >= 15 ? 'vio' : p.delta <= -15 ? 'org' : '') : kpi('Prospect rating', fr(n?.prospect), n && n.prospect == null ? 'age unknown, so no age adjustment' : 'adjusted for age · 0–100 at his position', 'blue') + kpi('Current rating', fr(n?.rating), 'against every player at his position') + kpi('Points per game', f2(p.r.pts), `${p.pts} in ${p.gp} games`)}</div>
  <div class="row" style="margin:16px 0 0"><button class="btn ${inList ? '' : 'pri'}" id="slbtn">${inList ? 'On shortlist · remove' : 'Add to scouting shortlist'}</button><button class="btn" id="pdl">Export scout profile</button></div>
  ${f ? `${sec('How the rating is built')}<div class="grid g2"><div class="card"><p class="small muted" style="margin:0 0 14px">Where he ranks among ${p.pos === 'D' ? 'defensemen' : 'forwards'} on each part of next season\'s projection. ${DEMO() ? 'Gray uses today\'s stats, blue adds the new ones.' : 'Uses the stats the NAHL records today.'}</p>
  ${part('Projected scoring', n.pPts, f.pPts)}${part('Projected games played', n.pGp, f.pGp)}${part('Chance of staying in the league', n.pStay, f.pStay)}</div>
  <div class="card"><h3 style="margin-bottom:12px">Next-season projection</h3>${kvs([['Points per game', `<b>${f2(Math.max(0, f.proj * .82))}–${f2(f.proj * 1.18)}</b>${DEMO() ? ` <span class="muted">(today\'s stats only: ${f2(n.proj)})</span>` : ''}`], ['Games played', `<b>${Math.max(0, Math.round(f.gp - 7))}–${Math.min(60, Math.round(f.gp + 7))}</b> of 60`], ['Stay-in-league', `${ord(f.pStay)} percentile at his position`], ['Shooting read', `${shotTxt(p)}; you\'d expect about ${f1(p.xg)} from his shots. ${p.gax >= 3 ? '<b class="org">Running hot.</b>' : p.gax <= -3 ? '<b class="blue">Due to heat up.</b>' : 'About right.'}`], ['Comparable', comps.map(q => `<a href="#player-${q.id}">${esc(q.name)}</a> (${fr(rating(q))})`).join(', ')]])}</div></div>` : '<div class="card" style="margin-top:18px">Players need 8 games to get a rating.</div>'}
  ${sec('Per game, with position percentile', DEMO() ? 'Gray bars are stats the NAHL keeps today. Blue bars are the added stats.' : `Percentile among ${p.pos === 'D' ? 'defensemen' : 'forwards'} with 8+ games. Shots count only games where his shots were recorded.`)}
  <div class="card"><div class="grid g2" style="gap:12px 36px">${stats.map(([l, k, fm, tr]) => { let pp = pctile(p, k); if (k === 'gv' && pp != null) pp = 100 - pp; return `<div style="display:grid;grid-template-columns:minmax(0,1fr) 56px minmax(0,1fr) 42px;gap:12px;align-items:center" class="small"><span>${l}</span><b style="text-align:right">${p.r[k] == null ? '–' : fm(p.r[k])}</b>${meter(pp ?? 0, tr ? '' : 'var(--mut)')}<span class="muted" style="text-align:right">${pp == null ? '–' : ord(pp)}</span></div>`; }).join('')}</div></div>
  ${sec('Recent games')}<div class="card scroll"><table><thead><tr><th>Date</th><th class="l">Opponent</th><th>G</th><th>A</th><th>Shots</th>${DEMO() ? '<th>Blocks</th><th>Hits</th>' : '<th>PIM</th>'}<th>+/-</th></tr></thead><tbody>
  ${log.map(b => { const g = gm[b[0]], home = g.home === p.team; return `<tr><td>${fmtDate(g.date)}</td><td class="l">${home ? 'vs' : '@'} ${esc(T[home ? g.away : g.home].city)}</td><td>${b[2]}</td><td>${b[3]}</td><td>${g.shotsRec ? b[4] : '<span class="muted">n/r</span>'}</td>${DEMO() ? `<td>${b[7]}</td><td>${b[8]}</td>` : `<td>${b[13]}</td>`}<td>${g.oniceRec ? sgn(b[14]) : '<span class="muted">n/r</span>'}</td></tr>`; }).join('')}</tbody></table></div>`;
};
after.player = id => {
  const p = PL[+id]; if (!p) return;
  $('#slbtn').onclick = async () => { if (S.shortlist[p.id]) await remove('shortlist', p.id); else { await save('shortlist', String(p.id), { pid: p.id, note: '', added: today() }); toast('Added to the shortlist. ' + storeNote()); } rerender(); };
  $('#pdl').onclick = () => download(`${p.name.replace(/\s+/g, '-')}-scout-profile.html`, profileHTML(p), 'text/html');
};
function profileHTML(p) {
  const t = T[p.team];
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(p.name)} scout profile</title><style>body{font:15px/1.5 system-ui;max-width:720px;margin:40px auto;color:#14171C}td{padding:4px 10px;border-bottom:1px solid #ddd}</style></head><body>
  <p style="color:#888">NAHL Command Center · ${DEMO() ? 'synthetic demo data' : 'NAHL data from nahl.com'} · through ${esc(D.meta.dataDate)}</p><h1>${esc(p.name)}</h1><p>#${p.no} · ${esc(p.role)} · ${esc(t.name)} · age ${p.age}${p.commit ? ' · ' + esc(p.commit) : ''}</p>
  <h2>Rating</h2><p>${DEMO() ? `Today's NAHL stats: <b>${p.nahl?.rating ?? '–'}</b> · With added stats: <b>${p.full?.rating ?? '–'}</b>` : `Prospect rating (adjusted for age): <b>${fr(p.nahl?.prospect)}</b> · Current rating: <b>${fr(p.nahl?.rating)}</b>`} (0–100 within position, NHL-trained model)</p>${p.dob ? `<p>Born ${esc(p.dob)} · ${esc(p.ht || '')}${p.wt ? ', ' + p.wt + ' lb' : ''} · ${esc(p.home || '')}</p>` : ''}
  <h2>Season</h2><table>${[['GP', p.gp], ['Goals', p.g], ['Assists', p.a], ['Points', p.pts], ['Shots/GP', f2(p.r.s)], ['Penalty minutes', p.pim], ['Plus/minus', sgn(p.pm)], ...(DEMO() ? [['Shot attempts/GP', f2(p.r.att)], ['Blocks/GP', f2(p.r.bk)], ['Hits/GP', f2(p.r.h)], ['Takeaways/GP', f2(p.r.tk)], ['Giveaways/GP', f2(p.r.gv)], ['Faceoff %', p.r.fo == null ? '–' : pc(p.r.fo)]] : [])].map(([a, b]) => `<tr><td>${a}</td><td><b>${b}</b></td></tr>`).join('')}</table>
  ${(DEMO() ? p.full : p.nahl) ? `<h2>Projection</h2><p>Next-season points per game ${f2((DEMO() ? p.full : p.nahl).proj * .82)}–${f2((DEMO() ? p.full : p.nahl).proj * 1.18)}; projected games ${Math.round((DEMO() ? p.full : p.nahl).gp)} of 60.</p>` : ''}</body></html>`;
}

// ============ DATA QUALITY ============
const OWNERS = ['Hockey operations', 'League statistician', 'Team scorer', 'Tracker coordinator', 'Communications'];
VIEWS.quality = () => {
  const rows = D.teams.map(t => ({ t, x: TT[t.id] })).sort((a, b) => a.x.homeShotsRec - b.x.homeShotsRec);
  const flag = r => { const f = []; if (r.x.homeShotsRec < .9) f.push(['Player shots missing', 't-org']); if (r.x.homeOnice < .9) f.push(['On-ice players missing', 't-org']); if (r.t.trackerAcc != null && r.t.trackerAcc < .95) f.push(['Tracker below 95%', 't-vio']); if (DEMO() && r.x.rinkBias && Math.abs(r.x.rinkBias - 1) > .12) f.push(['Rink bias', 't-blue']); return f; };
  const issues = Object.entries(S.issues).sort((a, b) => (a[1].status === 'Fixed') - (b[1].status === 'Fixed') || (b[1].created || '').localeCompare(a[1].created || ''));
  const flagged = rows.filter(r => flag(r).length);
  return title('Data quality', 'Is a bad number the player, or the scorekeeping? Rinks with missing or unreliable stats are flagged below. Open an issue and assign it to someone.') +
  `<div class="grid g4">${kpi('Player shots complete', p0(sum(G, g => g.shotsRec) / G.length), 'of games · target 95%', 'org')}${kpi('On-ice players recorded', p0(sum(G, g => g.oniceRec) / G.length), 'of games')}${DEMO() ? kpi('Tracker accuracy', pc(sum(D.teams, t => t.trackerAcc) / D.teams.length), 'weekly video audits') : kpi('Games checked', G.length, 'box scores read from nahl.com')}${kpi('Rinks flagged', flagged.length, `of ${D.teams.length}`)}</div>
  ${sec('Issues', storeNote())}<div class="card scroll">${issues.length ? `<table><thead><tr><th>Rink</th><th class="l">Problem</th><th class="l">Owner</th><th class="l">Status</th><th>Opened</th><th></th></tr></thead><tbody>${issues.map(([k, v]) => `<tr><td>${esc(T[v.team]?.name || v.team)}</td><td class="l">${esc(v.kind)}</td><td class="l"><select data-own="${esc(k)}" aria-label="Owner">${OWNERS.map(o => `<option ${v.owner === o ? 'selected' : ''}>${o}</option>`).join('')}</select></td><td class="l"><select data-st="${esc(k)}" aria-label="Status">${['Open', 'In progress', 'Fixed'].map(o => `<option ${v.status === o ? 'selected' : ''}>${o}</option>`).join('')}</select></td><td>${esc(v.created || '')}</td><td><button class="btn" data-idel="${esc(k)}">Delete</button></td></tr>`).join('')}</tbody></table>` : '<p class="muted" style="margin:0">No issues yet. Open one from a flagged rink below.</p>'}</div>
  ${sec('Flagged rinks', DEMO() ? 'Rink bias compares what gets counted at a team\'s home rink with its road games. 1.00 means it counts like everywhere else.' : 'Rinks where player shots or on-ice players are missing in more than 10% of home games.')}
  <div class="grid g2">${flagged.map(r => `<div class="card ent" style="--c:${DC[r.t.div]}"><div class="row sp"><h3>${tlink(r.t.id)}</h3><div class="chips">${flag(r).map(([a, c]) => `<span class="tag ${c}">${a}</span>`).join('')}</div></div>
  ${kvs([['Player shots', `${p0(r.x.homeShotsRec)} of ${r.x.homeN} home games`], ['On-ice players', p0(r.x.homeOnice)], ...(r.t.trackerAcc != null ? [['Tracker accuracy', pc(r.t.trackerAcc)]] : []), [DEMO() ? 'Rink bias' : 'Shots per game, home vs road', f2(r.x.rinkBias)]])}
  <div class="acts"><button class="btn pri" data-open="${r.t.id}" data-kind="${esc(flag(r)[0][0])}">Open issue</button></div></div>`).join('')}</div>`;
};
after.quality = () => {
  document.querySelectorAll('[data-open]').forEach(b => b.onclick = async () => { await save('issues', b.dataset.open + '-' + Date.now(), { team: b.dataset.open, kind: b.dataset.kind, owner: b.dataset.kind.startsWith('Tracker') ? 'Tracker coordinator' : 'League statistician', status: 'Open', created: today() }); toast('Issue opened. ' + storeNote()); rerender(); });
  document.querySelectorAll('[data-own]').forEach(s => s.onchange = () => save('issues', s.dataset.own, { ...S.issues[s.dataset.own], owner: s.value }));
  document.querySelectorAll('[data-st]').forEach(s => s.onchange = () => { save('issues', s.dataset.st, { ...S.issues[s.dataset.st], status: s.value }); s.blur(); setTimeout(rerender, 50); });
  document.querySelectorAll('[data-idel]').forEach(b => b.onclick = () => remove('issues', b.dataset.idel).then(rerender));
};

// ============ MARKETING STUDIO ============
const TPL = { points: ['POINTS LEADER', p => p.pts, 'points', p => `${p.g} G · ${p.a} A`], goals: ['GOAL SCORER', p => p.g, 'goals', p => DEMO() ? `${p.tr.s} shots` : `${p.pts} points`], hits: ['HIT LEADER', p => f1(p.r.h), 'hits per game', () => 'Added stat'], blocks: ['SHOT BLOCKER', p => f1(p.r.bk), 'blocks per game', () => 'Added stat'], faceoffs: ['FACEOFF KING', p => pc(p.r.fo), 'faceoffs won', p => `${p.tr.fw + p.tr.fl} draws`] };
function weekBox() { const [y, m, d] = D.meta.dataDate.split('-').map(Number); const d0 = new Date(y, m - 1, d - 6); const s0 = `${d0.getFullYear()}-${String(d0.getMonth() + 1).padStart(2, '0')}-${String(d0.getDate()).padStart(2, '0')}`; const gids = new Set(G.filter(g => g.date >= s0).map(g => g.id)); const w = {}; D.box.forEach(b => { if (gids.has(b[0])) { const x = w[b[1]] ||= { g: 0, a: 0, gp: 0 }; x.g += b[2]; x.a += b[3]; x.gp++; } }); return { w, n: gids.size, s0 }; }
function notes() {
  const top = D.players.slice().sort((a, b) => b.pts - a.pts || b.g - a.g), g1 = D.players.slice().sort((a, b) => b.g - a.g)[0], best = standings()[0], { w } = weekBox();
  const wk = Object.entries(w).sort((a, b) => (b[1].g + b[1].a) - (a[1].g + a[1].a))[0];
  const streak = D.teams.map(t => { let n = 0; for (const g of TT[t.id].games.slice().reverse()) { const h = g.home === t.id; if ((h ? g.hg : g.ag) > (h ? g.ag : g.hg)) n++; else break; } return { t, n }; }).sort((a, b) => b.n - a.n)[0];
  const gk = GKS.filter(g => g.gp >= 8).sort((a, b) => b.sv - a.sv)[0], fo = D.players.filter(p => p.r.fo != null && p.tr.fw + p.tr.fl >= 150).sort((a, b) => b.r.fo - a.r.fo)[0];
  return [`${top[0].name} (${T[top[0].team].name}) leads the league with ${top[0].pts} points in ${top[0].gp} games.`, g1.id !== top[0].id ? `${g1.name} (${T[g1.team].name}) leads in goals with ${g1.g}.` : '',
    wk ? `Player of the week: ${PL[wk[0]].name} (${T[PL[wk[0]].team].name}) had ${wk[1].g} goals and ${wk[1].a} assists in ${wk[1].gp} games.` : '', `${best.name} (${record(best)}) has the most points in the league, ${best.pts}.`,
    streak.n >= 3 ? `${streak.t.name} have won ${streak.n} straight.` : '', gk ? `${gk.name} (${T[gk.team].name}) leads goalies with 8+ games at a ${gk.sv.toFixed(3).replace(/^0/, '')} save percentage.` : '',
    fo && DEMO() ? `Added stat: ${fo.name} has won ${pc(fo.r.fo)} of his faceoffs, best in the league (150+ draws).` : ''].filter(Boolean);
}
VIEWS.studio = () => {
  const u = ui.studio, top = D.players.slice().sort((a, b) => b.pts - a.pts); if (!u.pid || !PL[u.pid]) u.pid = top[0].id;
  const { w, n, s0 } = weekBox(), wk = Object.entries(w).map(([k, v]) => ({ p: PL[k], ...v })).filter(x => x.p).sort((a, b) => (b.g + b.a) - (a.g + a.a) || b.g - a.g).slice(0, 5), sp = S.settings.sponsors || {};
  const cats = DEMO() ? [['hits', 'Hits', 'Hit of the Week'], ['blocks', 'Blocked shots', 'Shot Blocker'], ['faceoffs', 'Faceoff %', 'Faceoff King'], ['points', 'Points', 'Top Scorer']] : [['points', 'Points', 'Top Scorer'], ['goals', 'Goals', 'Goal of the Week']];
  if (!DEMO() && !['points', 'goals'].includes(u.tpl)) u.tpl = 'points';
  return title('League marketing', `Content for ${fmtDate(s0)}–${fmtDate(D.meta.dataDate)} (${n} games). Graphics include the stat definition and the date. Nothing here gets posted automatically.`) +
  `<div class="grid g2" style="align-items:start"><div class="card"><h3>Player card</h3><div class="row" style="margin:12px 0"><select id="cpid" aria-label="Player" style="flex:1">${top.slice(0, 80).map(p => `<option value="${p.id}" ${u.pid === p.id ? 'selected' : ''}>${esc(p.name)} · ${esc(p.team)} · ${p.pts} pts</option>`).join('')}</select>
  <select id="ctpl" aria-label="Template">${Object.entries(TPL).filter(([k]) => DEMO() || ['points', 'goals'].includes(k)).map(([k, v]) => `<option value="${k}" ${u.tpl === k ? 'selected' : ''}>${v[0][0] + v[0].slice(1).toLowerCase()}</option>`).join('')}</select></div>
  <canvas id="card" class="cardprev" width="1080" height="1350" aria-label="Player card preview"></canvas><div class="acts" style="margin-top:12px"><button class="btn pri" id="cdl">Download PNG</button></div></div>
  <div style="display:flex;flex-direction:column;gap:18px"><div class="card"><h3>Player of the week</h3><table style="margin-top:6px"><thead><tr><th>Player</th><th>GP</th><th>G</th><th>A</th><th>PTS</th></tr></thead><tbody>${wk.map(x => `<tr><td>${plink(x.p)} <span class="muted small">${esc(x.p.team)}</span></td><td>${x.gp}</td><td>${x.g}</td><td>${x.a}</td><td><b>${x.g + x.a}</b></td></tr>`).join('')}</tbody></table></div>
  <div class="card"><div class="row sp"><h3>Game notes</h3><button class="btn" id="ncopy">Copy</button></div><ul style="margin:10px 0 0;padding-left:18px;line-height:1.7">${notes().map(s => `<li>${esc(s)}</li>`).join('')}</ul></div>
  <div class="card"><h3>Sponsor categories</h3><p class="small muted" style="margin:2px 0 10px">${storeNote()}</p>${cats.map(([k, l, d]) => `<label style="display:grid;grid-template-columns:120px minmax(0,1fr);gap:10px;align-items:center;margin:8px 0" class="small"><span>${l}<br><span class="muted">${d}</span></span><input type="text" data-sp="${k}" value="${esc(sp[k] || '')}" placeholder="Sponsor name"></label>`).join('')}</div></div></div>`;
};
after.studio = () => {
  const u = ui.studio, cv = $('#card'), cx = cv.getContext('2d');
  const draw = () => {
    const p = PL[u.pid], t = T[p.team], [lab, val, unit, sub] = TPL[u.tpl], sp = (S.settings.sponsors || {})[u.tpl];
    cx.fillStyle = '#14171C'; cx.fillRect(0, 0, 1080, 1350); cx.fillStyle = '#C8102E'; cx.fillRect(0, 0, 1080, 18); cx.fillRect(80, 1110, 920, 6);
    cx.fillStyle = '#AEB5BD'; cx.font = '700 40px "Barlow Condensed", sans-serif'; cx.fillText((sp ? sp.toUpperCase() + ' ' : 'NAHL · ') + lab, 80, 130);
    cx.fillStyle = '#FFFFFF'; cx.font = '700 360px "Barlow Condensed", sans-serif'; cx.fillText(String(val(p)), 70, 560);
    cx.fillStyle = '#C9CED4'; cx.font = '500 48px "Libre Franklin", sans-serif'; cx.fillText(unit + ` in ${p.gp} games`, 84, 650);
    cx.fillStyle = '#FFFFFF'; cx.font = '700 104px "Barlow Condensed", sans-serif'; cx.fillText(p.name.toUpperCase(), 80, 920);
    cx.fillStyle = '#C9CED4'; cx.font = '500 42px "Libre Franklin", sans-serif'; cx.fillText(`#${p.no} · ${t.name} · ${sub(p)}`, 84, 1000);
    cx.fillStyle = '#8F969E'; cx.font = '400 28px "Libre Franklin", sans-serif'; cx.fillText(DEMO() ? `Synthetic demo data · through ${D.meta.dataDate}` : `Source: nahl.com · through ${fmtDate(D.meta.dataDate)}`, 80, 1190);
    cx.fillText(u.tpl === 'hits' ? 'Hit: deliberate body contact that separates an opponent from the puck.' : u.tpl === 'blocks' ? 'Blocked shot: the defender who stops an opponent’s shot attempt.' : u.tpl === 'faceoffs' ? 'Faceoff % = faceoffs won ÷ faceoffs taken.' : 'Points = goals + assists, official scoring.', 80, 1240);
  };
  document.fonts?.ready.then(draw); draw();
  $('#cpid').onchange = e => { u.pid = +e.target.value; draw(); };
  $('#ctpl').onchange = e => { u.tpl = e.target.value; draw(); };
  $('#cdl').onclick = () => cv.toBlob(b => download(`${PL[u.pid].name.replace(/\s+/g, '-')}-${u.tpl}.png`, b), 'image/png');
  $('#ncopy').onclick = async () => { try { await navigator.clipboard.writeText(notes().map(s => '• ' + s).join('\n')); toast('Game notes copied.'); } catch (e) { toast('Copy was blocked by the browser.'); } };
  document.querySelectorAll('[data-sp]').forEach(i => i.onchange = () => { const sp = { ...(S.settings.sponsors || {}), [i.dataset.sp]: i.value.slice(0, 60) }; S.settings.sponsors = sp; save('settings', 'sponsors', sp); draw(); toast('Sponsor saved.'); });
};

// ============ TRACKER ============
const EVS = [['SOG', 'Shot on goal'], ['MISS', 'Missed shot'], ['ATTB', 'Shot blocked'], ['BLK', 'Blocked a shot'], ['HIT', 'Hit'], ['FOW', 'Faceoff win'], ['TK', 'Takeaway', 2], ['GV', 'Giveaway', 2]];
const offPer = (g, side) => { const tot = side === 'home' ? g.hs : g.as_, a = Math.round(tot * .32), b = Math.round(tot * .34); return [a, b, tot - a - b]; };
VIEWS.tracker = () => {
  const u = ui.tracker; if (!u.gid) u.gid = G[G.length - 1].id;
  const g = G.find(x => x.id === u.gid), tid = g[u.side], rec = S.tracked[g.id]?.events || [], ro = roster(tid).sort((a, b) => a.no - b.no), ph2 = !!S.settings.pilot?.phase2;
  const cnt = (side, per, ev) => rec.filter(e => e.side === side && e.per === per && e.ev === ev).length;
  const chk = [1, 2, 3].map(per => ({ per, mine: cnt(u.side, per, 'SOG'), off: offPer(g, u.side)[per - 1] }));
  const byPl = {}; rec.filter(e => e.side === u.side).forEach(e => { (byPl[e.pid] ||= {})[e.ev] = ((byPl[e.pid] || {})[e.ev] || 0) + 1; });
  return title('Tracker app', 'What a tracker uses during a game. Tap the player, then the event. Each period\'s shot count is checked against the official total, so mistakes get fixed during the game.') +
  `<div class="card" style="margin-bottom:18px"><label class="small muted row" style="gap:8px">Game <select id="tgame" style="flex:1">${G.slice(-60).reverse().map(x => `<option value="${x.id}" ${x.id === u.gid ? 'selected' : ''}>${fmtDate(x.date)} · ${esc(T[x.away].name)} @ ${esc(T[x.home].name)}</option>`).join('')}</select></label></div>
  <div class="tracker"><div class="row sp" style="margin-bottom:16px"><div class="row"><button class="btn ${u.side === 'home' ? 'on' : ''}" data-side="home">${esc(T[g.home].city)} (home)</button><button class="btn ${u.side === 'away' ? 'on' : ''}" data-side="away">${esc(T[g.away].city)}</button></div>
  <div class="row">${[1, 2, 3].map(p => `<button class="btn ${u.per === p ? 'on' : ''}" data-per="${p}">Period ${p}</button>`).join('')}</div></div>
  <div class="row" style="align-items:flex-start;gap:20px"><div style="flex:1 1 320px"><div class="small" style="color:#AEB5BD;margin-bottom:8px">1 · Tap the player</div><div class="jgrid">${ro.map(p => `<button class="btn ${u.pid === p.id ? 'on' : ''}" data-pl="${p.id}" aria-label="#${p.no} ${esc(p.name)}"><b style="font:700 20px 'Libre Franklin',sans-serif">${p.no}</b><span style="font-size:10px;color:#C9CED4">${p.role}</span></button>`).join('')}</div></div>
  <div style="flex:1 1 360px"><div class="small" style="color:#AEB5BD;margin-bottom:8px">2 · Tap the event · selected: <b style="color:#fff">${u.pid ? '#' + PL[u.pid].no + ' ' + esc(PL[u.pid].name) : 'none'}</b></div>
  <div class="evgrid">${EVS.map(([k, l, ph]) => `<button class="btn" data-ev="${k}" ${!u.pid || (ph && !ph2) ? 'disabled' : ''}>${l}${ph && !ph2 ? ' · phase 2' : ''}</button>`).join('')}<button class="btn" id="undo" ${rec.length ? '' : 'disabled'} style="color:#F0A06B">Undo last</button></div>
  <div style="margin-top:14px;font-size:13px;color:#C9CED4">Last: ${rec.slice(-3).reverse().map(e => `P${e.per} #${PL[e.pid]?.no ?? '?'} ${EVS.find(x => x[0] === e.ev)[1]}`).join(' · ') || 'nothing yet'}</div></div></div>
  <div style="margin-top:18px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px">${chk.map(c => `<div style="border:1px solid ${c.mine === c.off ? '#2F6B45' : '#4A3A2E'};border-radius:10px;padding:10px 12px;font-size:13px">Period ${c.per} shots: yours <b>${c.mine}</b> · official <b>${c.off}</b><br><span style="color:${c.mine === c.off ? '#7FD39C' : '#F0A06B'}">${c.mine === c.off ? 'Matches' : c.mine < c.off ? `${c.off - c.mine} missing` : `${c.mine - c.off} extra`}</span></div>`).join('')}</div></div>
  ${sec(`Logged for ${esc(T[tid].name)}`, `${rec.length} events in this game. ${storeNote()}`, `<button class="btn" id="texp" ${rec.length ? '' : 'disabled'}>Export CSV</button>`)}
  <div class="card scroll"><table><thead><tr><th>Player</th>${EVS.map(e => `<th>${e[1]}</th>`).join('')}</tr></thead><tbody>${Object.entries(byPl).map(([pid, c]) => `<tr><td>#${PL[pid]?.no} ${esc(PL[pid]?.name)}</td>${EVS.map(e => `<td>${c[e[0]] || ''}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${EVS.length + 1}" class="muted">Nothing logged yet for this team.</td></tr>`}</tbody></table></div>`;
};
after.tracker = () => {
  const u = ui.tracker, g = G.find(x => x.id === u.gid), doc = () => S.tracked[g.id] || { gid: g.id, events: [] };
  const put = ev => { const d = doc(); save('tracked', String(g.id), { gid: g.id, events: [...d.events, ev].slice(-1500), updated: new Date().toISOString() }); rerender(); };
  $('#tgame').onchange = e => { u.gid = +e.target.value; u.pid = null; route(); };
  document.querySelectorAll('[data-side]').forEach(b => b.onclick = () => { u.side = b.dataset.side; u.pid = null; rerender(); });
  document.querySelectorAll('[data-per]').forEach(b => b.onclick = () => { u.per = +b.dataset.per; rerender(); });
  document.querySelectorAll('[data-pl]').forEach(b => b.onclick = () => { u.pid = +b.dataset.pl; rerender(); });
  document.querySelectorAll('[data-ev]').forEach(b => b.onclick = () => put({ per: u.per, side: u.side, pid: u.pid, ev: b.dataset.ev, at: new Date().toISOString() }));
  $('#undo').onclick = () => { const d = doc(); save('tracked', String(g.id), { ...d, events: d.events.slice(0, -1), updated: new Date().toISOString() }); rerender(); };
  const ex = $('#texp'); if (ex) ex.onclick = () => download(`tracked-${g.id}.csv`, ['game,period,team,jersey,player,event,time'].concat(doc().events.map(e => [g.id, e.per, g[e.side], PL[e.pid]?.no, `"${PL[e.pid]?.name}"`, e.ev, e.at].join(','))).join('\n'), 'text/csv');
};

// ============ METRICS ============
const MET = [['Per-game rate', 'Season total ÷ games played', 'How often a player does something in an average game. The NAHL has no ice time, so every rate is per game.'],
  ['Points', 'Goals + assists', 'Official scoring.'], ['Plus/minus', 'Even-strength and shorthanded goals for while on the ice − the same goals against', 'Mostly luck; missing when on-ice players are not recorded.'],
  ['Shot on goal', 'A shot that would have scored if the goalie had not stopped it; goals count', 'The team total is recorded every game; shots by player only at some rinks.'], ['Shot attempt', 'Shots on goal + missed shots + shots blocked by an opponent', 'Often called Corsi.'],
  ['Shot share', 'Team shots on goal ÷ (team + opponent shots on goal)', 'Above 50% means a team spends more time attacking.'], ['Shooting %', 'Goals ÷ shots on goal', 'Swings with luck; shot counts tell you whether scoring will hold up.'],
  ['Expected goals from shots', 'Shots × league shooting % for the position', 'Running hot: 3+ goals above it. Due to heat up: 3+ below.'], ['Faceoff %', 'Faceoffs won ÷ faceoffs taken', 'Shown after 50 draws.'],
  ['Blocked shot', 'Credited to the defender who stops an opponent\'s shot attempt', ''], ['Hit', 'Deliberate body contact that separates an opponent from the puck', 'The rulebook includes video examples.'],
  ['Takeaway / giveaway', 'Forced turnover won / own mistake that hands over the puck', 'Phase 2: varies more between scorekeepers.'], ['Current rating (0–100)', 'Percentile of the average of three projection percentiles (scoring, games played, staying in the league), within position', 'How good he is now. Used for lines and team pages. NHL-trained, using only the stats the NAHL records today. The tracking demo also shows it with added stats.'],
  ['Prospect rating (0–100)', 'The same three projections, compared with what players his age usually score', 'For scouts: a 17-year-old and a 20-year-old with the same numbers are not equal. Older players score about 0.3 standard deviations higher per year of age, so that is taken out. No prospect rating when his age is unknown.'],
  ['R²', '1 − Σ(actual − predicted)² ÷ Σ(actual − average)²', 'Share of the differences between players a prediction gets right.'], ['Rink bias index', 'Events per game at a team\'s home rink ÷ events per game in its road games', '1.00 counts like everyone else.'],
  ['Tracking coverage', 'Games with complete tracking ÷ games played', 'Missing data stays missing, never zero.'],
  ['Added stat', 'A stat the NAHL does not record today that one tracker per game would add', 'Marked ADDED throughout: missed and blocked shot attempts, blocks, hits, faceoffs, takeaways, giveaways, and shots by player at every rink.'],
  ['Unit strength', '0.55 × average rating + 0.15 × best shooter + 0.15 × best playmaker + 0.15 × average defense (shooter and playmaker capped at 75th pct), plus a faceoff bonus for the center', 'Weights shift with the focus: Score more or Shut them down. Uses position percentiles.'],
  ['Lineup strength', 'Weighted average of unit strengths: lines 1–4 weighted 1, 0.72, 0.48, 0.30; pairs 1–3 weighted 1, 0.72, 0.45', 'The optimizer swaps players until no swap raises it.'],
  ['Hidden value', 'Rating with added stats − rating on today\'s NAHL stats', '20+ points = the box score undervalues him.']];
VIEWS.metrics = () => title('Metric dictionary', 'What each number means and how it\'s figured.') + `<div class="grid g2">${MET.map(([a, b, c]) => `<div class="card"><h3>${a}</h3><p style="margin:8px 0 4px;font-family:ui-monospace,monospace;font-size:13px">${b}</p>${c ? `<p class="small muted" style="margin:0">${c}</p>` : ''}</div>`).join('')}</div>`;

// ============ SETUP ============
const PHASES = [['proof', 'Proof and pitch', 'Data pipeline, tests and rating built; brief shared', 'League agrees to a pilot'], ['pilot', 'Division pilot', 'Tracker app in one division; tests rerun on NAHL data; first dashboards', 'Tracker accuracy and value of the stats proven'], ['league', 'League-wide', 'All 36 teams tracked; lineup engine; marketing layer; scout profiles', 'Rollout targets agreed with the league are met'], ['expand', 'Expand', 'On-ice and line data; then NA3HL and NAPHL', '—']];
VIEWS.setup = () => {
  const pl = S.settings.pilot || {}, gates = S.settings.gates || {}, div = pl.division || 'Central', tr = pl.trackers || {};
  const src = [['NAHL stats (nahl.com)', 'Active', 't-blue', `${DATA.real.meta.games} games, ${DATA.real.players.length} skaters, ${DATA.real.teams.length} teams, through ${fmtDate(DATA.real.meta.dataDate)}. Read from the public stats pages every morning.`], ['Demo league', 'Tracking demo only', 't-blue', 'Made-up teams and stats, used only to show what the added stats would change.'], ['Official NAHL data feed', 'Not connected', 't-org', 'A licensed GameSheet feed through the league office would replace reading the public pages.'],
    ['Tracked events (this app)', db ? 'Live' : 'This browser only', db ? 't-blue' : 't-org', 'Tracker entries, lineups, shortlists, issues, feedback and settings.'], ['NHL reference data', 'Loaded', 't-blue', 'Used to train the ratings until there\'s enough NAHL data.'], ['NATV video', 'Not connected', 't-org', 'For audits and clips; access and rights to be agreed.']];
  return title('Rollout plan', 'Where the data comes from, how the pilot is set up, and what each phase needs before moving on.') +
  `${sec('Data sources')}<div class="grid g3">${src.map(([a, b, c, d]) => `<div class="card ent" style="--c:${c === 't-blue' ? '#1D4E89' : '#D9661F'}"><div class="row sp"><h3>${a}</h3><span class="tag ${c}">${b}</span></div><p class="small muted" style="margin:0">${d}</p></div>`).join('')}</div>
  ${sec('Pilot settings', storeNote())}<div class="card"><div class="grid g2"><div><label class="row small" style="margin-bottom:12px;gap:8px">Pilot division <select id="spdiv">${DIVS.map(d => `<option ${d === div ? 'selected' : ''}>${d}</option>`).join('')}</select></label>
  <label class="row small" style="margin-bottom:12px;gap:8px"><input type="checkbox" id="spph2" ${pl.phase2 ? 'checked' : ''} style="width:18px;height:18px"> Turn on phase 2 events (takeaways, giveaways)</label>
  <label class="row small" style="gap:8px">Accuracy target <input type="number" id="spacc" min="80" max="100" value="${pl.target || 95}" style="width:90px"> %</label></div>
  <div><div class="small muted" style="margin-bottom:6px">Tracker for each home rink</div>${divTeams(div).map(t => `<label style="display:grid;grid-template-columns:150px minmax(0,1fr);gap:10px;align-items:center;margin:6px 0" class="small"><span>${esc(t.city)}</span><input type="text" data-trk="${t.id}" value="${esc(tr[t.id] || '')}" placeholder="Name or role"></label>`).join('')}</div></div>
  <div class="acts" style="margin-top:14px"><button class="btn pri" id="spsave">Save pilot settings</button></div></div>
  ${sec('Rollout phases and gates', 'Check the box when a phase is done.')}<div class="grid g2">${PHASES.map(([k, a, b, c], i) => `<div class="card ent" style="--c:${gates[k] ? '#17693A' : '#C3C9D0'}"><div class="row sp"><h3>${i + 1}. ${a}</h3><label class="small row" style="gap:6px"><input type="checkbox" data-gate="${k}" ${gates[k] ? 'checked' : ''} style="width:18px;height:18px">Gate passed</label></div>${kvs([['Ships', b], ['Gate', c]])}</div>`).join('')}</div>
  ${sec('Who sees what', 'The real version needs logins by role and a privacy policy, since most players are minors.')}<div class="grid g4">${[['League office', 'Everything, all teams', 'Settings, issues, marketing'], ['Team staff', 'Their team in detail, league comparisons', 'Lineups, their tracker entries'], ['Scouts', 'Player profiles and ratings', 'Shortlists and notes'], ['Trackers', 'Tracker app for their games', 'Their game events']].map(([a, b, c]) => `<div class="card"><h3>${a}</h3>${kvs([['Sees', b], ['Changes', c]]).replace('130px', '70px')}</div>`).join('')}</div>`;
};
after.setup = () => {
  $('#spdiv').onchange = e => { S.settings.pilot = { ...(S.settings.pilot || {}), division: e.target.value }; rerender(); };
  $('#spsave').onclick = () => { const trackers = {}; document.querySelectorAll('[data-trk]').forEach(i => { if (i.value.trim()) trackers[i.dataset.trk] = i.value.trim().slice(0, 60); }); const pl = { division: $('#spdiv').value, phase2: $('#spph2').checked, target: +$('#spacc').value || 95, trackers: { ...(S.settings.pilot?.trackers || {}), ...trackers } }; S.settings.pilot = pl; save('settings', 'pilot', pl); toast('Pilot settings saved.'); };
  document.querySelectorAll('[data-gate]').forEach(c => c.onchange = () => { const gt = { ...(S.settings.gates || {}), [c.dataset.gate]: c.checked }; S.settings.gates = gt; save('settings', 'gates', gt); rerender(); });
};

// ============ PLAY DEMO (guided tour) ============
let tourAt = -1;
function tourSync() {
  let p = $('#tourpanel'); if (tourAt < 0) { p?.remove(); return; }
  const st = tourSteps(), [h, t, txt] = st[tourAt];
  if (!p) { p = document.createElement('div'); p.className = 'panel'; p.id = 'tourpanel'; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', 'Demo walkthrough'); document.body.append(p); }
  p.innerHTML = `<div class="small muted">Demo · step ${tourAt + 1} of ${st.length}</div><h3 style="margin:6px 0 8px;font-size:18px">${esc(t)}</h3><p style="margin:0 0 16px;font-size:14px">${esc(txt)}</p><div class="row sp"><button class="btn" id="tclose">Close</button><div class="row"><button class="btn" id="tprev" ${tourAt ? '' : 'disabled'}>Back</button><button class="btn pri" id="tnext">${tourAt === st.length - 1 ? 'Finish' : 'Next'}</button></div></div>`;
  $('#tclose').onclick = () => { tourAt = -1; tourSync(); };
  $('#tprev').onclick = () => { tourAt--; go(st[tourAt][0]); };
  $('#tnext').onclick = () => { if (tourAt === st.length - 1) { tourAt = -1; tourSync(); toast('That’s the tour. Use Feedback to leave comments on any page.'); } else { tourAt++; go(st[tourAt][0]); } };
}
$('#tour').onclick = () => { $('#fbpanel')?.remove(); tourAt = 0; go(tourSteps()[0][0]); };

// ============ FEEDBACK ============
function feedbackPanel() {
  let p = $('#fbpanel'); if (p) { p.remove(); return; }
  tourAt = -1; tourSync();
  p = document.createElement('div'); p.className = 'panel'; p.id = 'fbpanel'; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', 'Feedback');
  let who = ''; try { who = localStorage.getItem('mcc-name') || ''; } catch (e) {}
  const list = Object.values(S.feedback).sort((a, b) => (b.at || '').localeCompare(a.at || '')).slice(0, 8);
  p.innerHTML = `<div class="row sp"><h3 style="font-size:18px">Feedback</h3><button class="btn" id="fbclose">Close</button></div><p class="small muted" style="margin:6px 0 12px">On: <b>${esc(CRUMB[cur.split('-')[0]]?.(cur.slice(cur.split('-')[0].length + 1)) || 'Overview')}</b>. ${db ? 'Everyone with access to this page sees feedback.' : 'Saved in this browser only.'}</p>
  <label class="small">Your name<input type="text" id="fbname" value="${esc(who)}" style="width:100%;margin:4px 0 10px"></label>
  <label class="small">What should change?<textarea id="fbtext" rows="4" style="width:100%;margin-top:4px"></textarea></label>
  <div class="row" style="margin:10px 0 4px"><button class="btn pri" id="fbsend">Save feedback</button>${list.length ? '<button class="btn" id="fbexp">Download all feedback</button>' : ''}</div>${db ? '' : '<p class="small muted" style="margin:6px 0 0">To send it in, download your feedback and email the file.</p>'}
  ${list.length ? `<div class="small muted" style="margin-top:14px">Recent</div>${list.map(f => `<div style="border-top:1px solid var(--line);padding:9px 0;font-size:13px"><b>${esc(f.name || 'Anonymous')}</b> <span class="muted">on <a href="#${esc(f.page)}">${esc(f.pageName || f.page)}</a> · ${esc((f.at || '').slice(0, 10))}</span><div>${esc(f.text)}</div></div>`).join('')}` : ''}`;
  document.body.append(p);
  $('#fbclose').onclick = () => p.remove();
  const fx = $('#fbexp'); if (fx) fx.onclick = () => download('command-center-feedback.txt', Object.values(S.feedback).sort((a, b) => (a.at || '').localeCompare(b.at || '')).map(f => `${(f.at || '').slice(0, 16).replace('T', ' ')} · ${f.name || 'Anonymous'} · ${f.pageName || f.page}\n${f.text}\n`).join('\n'), 'text/plain');
  $('#fbsend').onclick = async () => { const text = $('#fbtext').value.trim(); if (!text) { $('#fbtext').focus(); return; } const name = $('#fbname').value.trim().slice(0, 60); try { localStorage.setItem('mcc-name', name); } catch (e) {}
    const base = cur.split('-')[0]; await save('feedback', 'f' + Date.now(), { name, text: text.slice(0, 2000), page: cur, pageName: CRUMB[base]?.(cur.slice(base.length + 1)) || cur, at: new Date().toISOString() }); p.remove(); toast('Thanks, feedback saved.'); };
}
$('#fbopen').onclick = feedbackPanel;
$('#menu').onclick = () => $('#side').classList.toggle('open');// ============ shared: added-stat marker, crumbs ============
const ADD = '<span class="add" title="Not recorded by the NAHL today; part of the proposed added stats">added</span>';
Object.assign(CRUMB, { demolines: () => 'Lines with added stats', overview: () => 'Home', lines: () => 'Lineup Optimizer', lineup: () => 'Game day', teams: () => 'Standings', players: () => 'Prospect board',
  scouting: () => 'Hidden value', compare: () => 'Compare players', shortlist: () => 'Shortlist', stats: () => "Stats we're adding", setup: () => 'Rollout plan', studio: () => 'League marketing' });
const gainTxt = x => (x >= 0 ? '+' : '') + x.toFixed(1);
const teamSel = (cur, label = 'Choose your team') => `<label class="teampick"><span>${label}</span><select class="teamsel" aria-label="${label}">${D.teams.slice().sort((a, b) => a.name < b.name ? -1 : 1).map(t => `<option value="${t.id}" ${t.id === cur ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></label>`;
function bindTeamSel(goTeam) {
  document.querySelectorAll('.teamsel').forEach(s => s.onchange = () => {
    ui.myteam = s.value; try { localStorage.setItem('mcc-team', s.value); } catch (e) {}
    const ms = $('#myteamsel'); if (ms) ms.value = s.value;
    ui.lineup.team = s.value; ui.lineup.out = new Set();
    if (goTeam) go('team-' + s.value.toLowerCase()); else route();
  });
}
const demoBanner = () => `<div class="demobar"><b>Demo league.</b> Teams, players and stats on this page are made up, to show what the stats the NAHL doesn't record would add. <a href="#overview">Back to real NAHL data</a></div>`;
const avg = a => { const b = a.filter(v => v != null && !isNaN(v)); return b.length ? sum(b) / b.length : null; };
const seg = (attr, cur, opts) => `<div class="seg" role="group">${opts.map(([v, l]) => `<button class="btn ${cur === v ? 'pri' : ''}" data-${attr}="${v}" aria-pressed="${cur === v}">${l}</button>`).join('')}</div>`;
const last = p => { const w = p.name.split(' '); return w.length > 1 ? w.slice(1).join(' ') : p.name; };
const commitTag = p => !DEMO() ? (p.age != null ? `<span class="tag">Age ${p.age}</span>` : '') : p.commit ? `<span class="tag t-good">${esc(p.commit)}</span>` : '<span class="tag">Uncommitted</span>';

// ============ LINE OPTIMIZER (engine) ============
// Each player gets position percentiles from the chosen stats. A line's value rewards strong players overall
// plus complementary roles: a shooter, a playmaker, defensive play, and (with added stats) a center who wins draws.
// Top lines are weighted more, so the best combinations land on lines 1 and 2. Local search swaps players until nothing improves.
const FOCUS = { balanced: { o: .55, s: .15, p: .15, d: .15, f: .08 }, offense: { o: .45, s: .25, p: .25, d: .05, f: .05 }, defense: { o: .45, s: .08, p: .07, d: .40, f: .12 } };
const FOCUSL = { balanced: 'Balanced', offense: 'Score more', defense: 'Shut them down' };
const FW = [1, .72, .48, .3], DW = [1, .72, .45], CAP = 75;
function prof(p, basis) {
  const P = k => pctile(p, k), add = basis === 'added';
  return { p, overall: rating(p, add ? 'full' : 'nahl') ?? 0, shoot: (add ? P('s') : P('g')) ?? 0, play: P('a') ?? 0,
    def: (add ? avg([P('bk'), P('tk'), P('gv') == null ? null : 100 - P('gv')]) : P('pm')) ?? 50, fo: add && p.role === 'C' ? P('fo') : null, phys: add ? P('h') : null };
}
function unitVal(u, focus, center) {
  const w = FOCUS[focus], x = u.filter(Boolean); if (!x.length) return 0;
  let v = w.o * avg(x.map(q => q.overall)) + w.s * Math.min(CAP, Math.max(...x.map(q => q.shoot))) + w.p * Math.min(CAP, Math.max(...x.map(q => q.play))) + w.d * avg(x.map(q => q.def));
  if (center && x[0]?.fo != null) v += w.f * (x[0].fo - 50);
  return v * x.length / u.length;
}
function unitRole(u, basis) {
  const x = u.filter(Boolean); if (!x.length) return '';
  const mx = k => Math.max(...x.map(q => q[k] ?? 0)), mn = k => avg(x.map(q => q[k]));
  if (mx('shoot') >= 70 && mx('play') >= 70) return 'Scoring';
  if (mn('def') >= 60 && mx('shoot') < 70) return 'Shutdown';
  if (basis === 'added' && mn('phys') >= 62) return 'Energy';
  return 'Two-way';
}
function strength(lines, pairs, focus) {
  const t = sum(lines.map((l, i) => FW[i] * unitVal(l, focus, true))) + sum(pairs.map((l, i) => DW[i] * unitVal(l, focus)));
  return t / (sum(FW) + sum(DW));
}
function search(units, wts, spare, focus, center, legal) {
  // units: array of arrays of profs (slot 0 = center for forwards). Swap any two positions (incl. spares) while it helps.
  const score = () => sum(units.map((u, i) => wts[i] * unitVal(u, focus, center)));
  let best = score(), improved = true, n = 0;
  const pos = []; units.forEach((u, i) => u.forEach((_, j) => pos.push([i, j]))); spare.forEach((_, k) => pos.push([-1, k]));
  const get = ([i, j]) => i < 0 ? spare[j] : units[i][j], set = ([i, j], v) => { if (i < 0) spare[j] = v; else units[i][j] = v; };
  while (improved && n++ < 60) {
    improved = false;
    for (let a = 0; a < pos.length; a++) for (let b = a + 1; b < pos.length; b++) {
      const A = get(pos[a]), B = get(pos[b]); if (!legal(pos[a], B) || !legal(pos[b], A)) continue;
      set(pos[a], B); set(pos[b], A); const s = score();
      if (s > best + 1e-9) { best = s; improved = true; } else { set(pos[a], A); set(pos[b], B); }
    }
  }
  return units;
}
function optimize(tid, out, basis, focus) {
  const ro = roster(tid).filter(p => !out.has(p.id) && p.gp > 0).map(p => prof(p, basis)).sort((a, b) => b.overall - a.overall);
  const F = ro.filter(q => q.p.pos === 'F'), Dd = ro.filter(q => q.p.pos === 'D');
  const Cs = F.filter(q => q.p.role === 'C'), Ws = F.filter(q => q.p.role !== 'C'), nC = Cs.length;
  const pool = [...Cs, ...Ws];
  const lines = [0, 1, 2, 3].map(() => [null, null, null]);
  // seed: centers to center slots, wingers fill the rest, best first
  const cq = Cs.slice(), wq = Ws.slice();
  lines.forEach(l => { l[0] = cq.shift() || wq.shift() || null; });
  lines.forEach(l => { l[1] = wq.shift() || cq.shift() || null; l[2] = wq.shift() || cq.shift() || null; });
  const fsp = [...cq, ...wq];
  const legalF = ([i, j], q) => !q || j !== 0 || i < 0 || q.p.role === 'C' || nC < 4;
  search(lines, FW, fsp, focus, true, legalF);
  const dq = Dd.slice(), pairs = [0, 1, 2].map(() => [dq.shift() || null, dq.shift() || null]);
  search(pairs, DW, dq, focus, false, () => true);
  lines.sort((a, b) => unitVal(b, focus, true) - unitVal(a, focus, true)); pairs.sort((a, b) => unitVal(b, focus) - unitVal(a, focus));
  // within a line, put the center first, then the better winger
  return { lines, pairs, spare: [...fsp, ...dq].filter(Boolean), strength: strength(lines, pairs, focus), pool };
}
function currentLines(tid, out, basis) {
  const ro = roster(tid).filter(p => !out.has(p.id) && p.gp > 0).map(p => prof(p, basis));
  const lines = [0, 1, 2, 3].map(l => { const c = ro.find(q => q.p.pos === 'F' && q.p.role === 'C' && q.p.line === l) || null; const w = ro.filter(q => q.p.pos === 'F' && q.p.role !== 'C' && q.p.line === l).sort((a, b) => b.overall - a.overall).slice(0, 2); return [c, w[0] || null, w[1] || null]; });
  const pairs = [0, 1, 2].map(l => { const d = ro.filter(q => q.p.pos === 'D' && q.p.line === l).slice(0, 2); return [d[0] || null, d[1] || null]; });
  return { lines, pairs };
}
const slotOf = (L, id) => { for (let i = 0; i < L.lines.length; i++) if (L.lines[i].some(q => q?.p.id === id)) return 'L' + (i + 1); for (let i = 0; i < L.pairs.length; i++) if (L.pairs[i].some(q => q?.p.id === id)) return 'P' + (i + 1); return null; };
const slotName = s => !s ? 'out of the lineup' : s[0] === 'L' ? 'line ' + s[1] : 'pair ' + s[1];
function strengths(q, basis) {
  const add = basis === 'added', p = q.p;
  const k = [['s', 'shots'], ['a', 'playmaking'], ['g', 'goals'], ...(add ? [['bk', 'blocks'], ['tk', 'takeaways'], ['h', 'hits'], ['fo', 'faceoffs']] : [['pm', 'plus/minus']])];
  return k.map(([x, l]) => ({ l, v: pctile(p, x) })).filter(x => x.v != null && x.v >= 60).sort((a, b) => b.v - a.v).slice(0, 2).map(x => `${x.l} ${ord(x.v)} pct`).join(', ') || 'depth';
}
function unitHTML(u, i, kind, basis, focus) {
  const lab = kind === 'F' ? `Line ${i + 1}` : `Pair ${i + 1}`, x = u.filter(Boolean);
  return `<div class="slot"><div><b>${lab}</b><div class="small muted">${unitRole(u, basis)}</div></div>
  <div>${x.map((q, j) => `<div class="small" style="padding:2px 0"><a href="#player-${q.p.id}">${esc(q.p.name)}</a> <span class="muted">${kind === 'F' && j === 0 && q.p.role === 'C' ? 'C' : q.p.role} · ${strengths(q, basis)}</span></div>`).join('') || '<span class="muted small">Not enough players</span>'}</div>
  <div style="text-align:right"><b class="num" style="font-size:18px">${Math.round(unitVal(u, focus, kind === 'F'))}</b><div class="small muted">strength</div></div></div>`;
}

// ============ LINE OPTIMIZER (page) ============
VIEWS.lines = () => DEMO() ? linesDemo() : linesReal();
function linesReal() {
  const u = ui.lineup; if (!u.team || !T[u.team]) u.team = ui.myteam;
  const opt = optimize(u.team, u.out, 'today', u.focus);
  const ro = roster(u.team).sort((a, b) => a.pos === b.pos ? (rating(b) ?? -1) - (rating(a) ?? -1) : a.pos > b.pos ? -1 : 1);
  const opts = D.teams.slice().sort((a, b) => a.name < b.name ? -1 : 1).map(t => `<option value="${t.id}" ${u.team === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('');
  return title('Lineup Optimizer', 'Builds four forward lines and three D pairs from the roster, using the stats the NAHL keeps today. Best players go on top, and each line gets a scorer, a playmaker and someone who defends.') +
  `<div class="card" style="margin-bottom:18px"><div class="row" style="gap:14px 22px"><label class="small muted row" style="gap:8px">Team <select id="lteam">${opts}</select></label>
  <div class="row" style="gap:8px"><span class="small muted">Focus</span>${seg('focus', u.focus, Object.entries(FOCUSL))}</div><button class="btn pri" id="lsave" style="margin-left:auto">Save these lines</button></div>
  <details style="margin-top:14px"><summary class="small" style="cursor:pointer">Injured or scratched players (${u.out.size} out)</summary><div class="grid g4" style="gap:4px 16px;margin-top:10px">${ro.map(p => `<label class="row small" style="gap:8px;flex-wrap:nowrap"><input type="checkbox" data-av="${p.id}" ${u.out.has(p.id) ? '' : 'checked'} style="width:16px;height:16px">${esc(p.name)} <span class="muted">${p.role}</span></label>`).join('')}</div></details></div>
  <div class="grid g2" style="align-items:start"><div class="card"><h3>Suggested lines</h3><p class="small muted" style="margin:2px 0 6px">${esc(FOCUSL[u.focus])} · ${esc(T[u.team].name)}</p>${opt.lines.map((l, i) => unitHTML(l, i, 'F', 'today', u.focus)).join('')}</div>
  <div class="card"><h3>Suggested D pairs</h3><p class="small muted" style="margin:2px 0 6px">Extras: ${opt.spare.map(q => esc(q.p.name)).join(', ') || 'none'}.</p>${opt.pairs.map((l, i) => unitHTML(l, i, 'D', 'today', u.focus)).join('')}</div></div>
  <div class="card ent" style="--c:#1D4E89;margin-top:18px"><div class="row sp"><h3>What added stats would change</h3>${ADD}</div><p style="margin:0">Today the optimizer only has goals, assists, penalties, plus/minus and shots, so defensive players look about the same, and the NAHL lists forwards as F with no center or wing. With blocks, hits, faceoffs and takeaways it can pick out shutdown players and the right center for big draws. In the demo league, adding them changes about half of all lineup spots.</p><div class="acts"><a class="btn" href="#demolines">See it in the demo</a><a class="btn" href="#lineup">Take these to game day</a></div></div>
  <p class="small muted">Strength runs roughly 0–100: the average player rating on the line, plus credit for a scorer, a playmaker and some defense. Top lines count more. The NAHL doesn\'t publish line combinations, so these can\'t be compared with what a coach is running yet.</p>`;
}
function linesDemo() {
  const u = ui.lineup; if (!u.team || !T[u.team]) u.team = 'HPI';
  const opt = optimize(u.team, u.out, u.basis, u.focus), cur = currentLines(u.team, u.out, u.basis);
  const curS = strength(cur.lines, cur.pairs, u.focus);
  const other = optimize(u.team, u.out, u.basis === 'added' ? 'today' : 'added', u.focus);
  const todayL = u.basis === 'added' ? other : opt, addL = u.basis === 'added' ? opt : other;
  const ids = opt.pool.map(q => q.p.id).concat(roster(u.team).filter(p => p.pos === 'D').map(p => p.id));
  const differ = ids.filter(id => slotOf(todayL, id) !== slotOf(addL, id)).length;
  const moves = roster(u.team).map(p => ({ p, a: slotOf(cur, p.id), b: slotOf(opt, p.id) })).filter(m => m.a !== m.b && (m.a || m.b));
  const ro = roster(u.team).sort((a, b) => a.pos === b.pos ? (rating(b) ?? -1) - (rating(a) ?? -1) : a.pos > b.pos ? -1 : 1);
  const opts = D.teams.slice().sort((a, b) => a.name < b.name ? -1 : 1).map(t => `<option value="${t.id}" ${u.team === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('');
  return title('Lines with added stats', 'The Lineup Optimizer on the demo league, where the coach\'s current lines are known and every added stat exists. Flip between today\'s stats and the added stats to see what changes.') +
  `<div class="card" style="margin-bottom:18px"><div class="row" style="gap:14px 22px"><label class="small muted row" style="gap:8px">Team <select id="lteam">${opts}</select></label>
  <div class="row" style="gap:8px"><span class="small muted">Build with</span>${seg('basis', u.basis, [['today', "Today's NAHL stats"], ['added', 'With added stats']])}</div>
  <div class="row" style="gap:8px"><span class="small muted">Focus</span>${seg('focus', u.focus, Object.entries(FOCUSL))}</div></div>
  <details style="margin-top:14px"><summary class="small" style="cursor:pointer">Injured or scratched players (${u.out.size} out)</summary><div class="grid g4" style="gap:4px 16px;margin-top:10px">${ro.map(p => `<label class="row small" style="gap:8px;flex-wrap:nowrap"><input type="checkbox" data-av="${p.id}" ${u.out.has(p.id) ? '' : 'checked'} style="width:16px;height:16px">${esc(p.name)} <span class="muted">${p.role}</span></label>`).join('')}</div></details></div>
  <div class="grid g4">${kpi('Lineup strength now', Math.round(curS), 'the coach\'s current lines')}${kpi('Suggested lineup', Math.round(opt.strength), `${gainTxt(opt.strength - curS)} vs now`, opt.strength - curS >= 1 ? 'blue' : '')}${kpi('Players moved', moves.length, 'to get there')}${kpi('Spots that change', differ, 'when you switch to added stats', 'vio')}</div>
  <div class="card ent" style="--c:#1D4E89;margin-top:18px"><div class="row sp"><h3>${u.basis === 'added' ? 'Built with the stats we\'re adding' : 'Built only with what the NAHL records today'}</h3>${u.basis === 'added' ? ADD : '<span class="tag">Today\'s stats</span>'}</div>
  <p style="margin:0">${u.basis === 'added' ? `Here it also counts shots, blocks, hits, faceoffs, takeaways and giveaways. That\'s how it can tell a real shutdown defenseman from one who just isn\'t scoring, and which center should take the big draws. ` : `Here it only has goals, assists, penalties and plus/minus (where it was recorded), so defensive players all look about the same. `}Switching between the two changes <b>${differ}</b> spots on this roster.</p></div>
  <div class="grid g2" style="margin-top:18px;align-items:start"><div class="card"><h3>Current lines</h3><p class="small muted" style="margin:2px 0 6px">As the coach has them now.</p>${cur.lines.map((l, i) => unitHTML(l, i, 'F', u.basis, u.focus)).join('')}${cur.pairs.map((l, i) => unitHTML(l, i, 'D', u.basis, u.focus)).join('')}</div>
  <div class="card"><div class="row sp"><h3>Suggested lines</h3><button class="btn pri" id="lsave">Save these lines</button></div><p class="small muted" style="margin:2px 0 6px">${esc(FOCUSL[u.focus])} · ${u.basis === 'added' ? 'with added stats' : "today's stats"}.</p>${opt.lines.map((l, i) => unitHTML(l, i, 'F', u.basis, u.focus)).join('')}${opt.pairs.map((l, i) => unitHTML(l, i, 'D', u.basis, u.focus)).join('')}
  <p class="small muted" style="margin:12px 0 0">Extras: ${opt.spare.map(q => esc(q.p.name)).join(', ') || 'none'}.</p></div></div>
  ${sec('What changes', 'Who moves where.', '<a class="btn" href="#lineup">Take these to game day</a>')}
  <div class="card">${moves.length ? kvs(moves.map(m => [`<a href="#player-${m.p.id}">${esc(m.p.name)}</a>`, `${slotName(m.a)} → <b>${slotName(m.b)}</b>`])) : '<p class="muted" style="margin:0">No changes. The current lines are already the best the optimizer found.</p>'}</div>
  <p class="small muted">Strength runs roughly 0–100. It\'s the average player rating on the line, plus credit for having a shooter, a playmaker and some defense, and with added stats a center who wins draws. Top lines count more. For now, lines are judged on each player\'s own numbers. Seeing how a line actually plays together needs on-ice tracking, which comes in phase 2.</p>`;
};
after.lines = () => {
  const u = ui.lineup, B = DEMO() ? u.basis : 'today';
  $('#lteam').onchange = e => { u.team = e.target.value; u.out = new Set(); route(); };
  document.querySelectorAll('[data-basis]').forEach(b => b.onclick = () => { u.basis = b.dataset.basis; rerender(); });
  document.querySelectorAll('[data-focus]').forEach(b => b.onclick = () => { u.focus = b.dataset.focus; rerender(); });
  document.querySelectorAll('[data-av]').forEach(c => c.onchange = () => { const id = +c.dataset.av; c.checked ? u.out.delete(id) : u.out.add(id); rerender(); setTimeout(() => { const d = document.querySelector('details'); if (d) d.open = true; }, 0); });
  $('#lsave').onclick = async () => { const o = optimize(u.team, u.out, B, u.focus); await save('lineups', u.team + '-' + Date.now(), { team: u.team, opp: u.opp || '', focus: u.focus, basis: B, out: [...u.out], lines: o.lines.map(l => l.filter(Boolean).map(q => q.p.id)), pairs: o.pairs.map(l => l.filter(Boolean).map(q => q.p.id)), saved: new Date().toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) }); toast('Lines saved. ' + storeNote()); };
};

// ============ GAME DAY ============
function planFor(opp) { const x = TT[opp]; if (x.gfpg - LG.gfpg >= .3) return ['defense', `They score ${f2(x.gfpg)} a game (${ord(rank(opp, 'gfpg'))} in the league). Focus on defense.`];
  if (x.gapg - LG.gapg >= .3) return ['offense', `They give up ${f2(x.gapg)} a game (${ord(rank(opp, 'gapg'))}-most in the league). Push the pace.`];
  return ['balanced', 'They\'re about average at both ends. Play your normal game.']; }
VIEWS.lineup = () => {
  const u = ui.lineup; if (!u.team || !T[u.team]) u.team = ui.myteam; if (!u.opp || u.opp === u.team || !T[u.opp]) u.opp = D.teams.find(t => t.id !== u.team && t.div === T[u.team].div).id;
  const [sug, why] = planFor(u.opp), focus = u.gfocus || sug;
  const L = optimize(u.team, u.out, 'today', focus), O = optimize(u.opp, new Set(), 'today', 'balanced');
  const o = T[u.opp], ox = TT[u.opp], oro = roster(u.opp), threats = oro.slice().sort((a, b) => b.pts - a.pts).slice(0, 4);
  const ourC = roster(u.team).filter(p => p.role === 'C' && p.r.fo != null && !u.out.has(p.id)).sort((a, b) => b.r.fo - a.r.fo), theirC = oro.filter(p => p.role === 'C' && p.r.fo != null).sort((a, b) => b.r.fo - a.r.fo);
  const shut = L.lines.map((l, i) => ({ l, i, d: avg(l.filter(Boolean).map(q => q.def)) })).sort((a, b) => b.d - a.d)[0];
  const last5 = ox.games.slice(-5).map(g => { const h = g.home === u.opp, gf = h ? g.hg : g.ag, ga = h ? g.ag : g.hg; return `<span class="tag ${gf > ga ? 't-blue' : 't-org'}">${gf > ga ? 'W' : g.ot ? 'OTL' : 'L'} ${gf}-${ga}</span>`; }).join(' ');
  const saved = Object.entries(S.lineups).filter(([k, v]) => v.team === u.team).sort((a, b) => (b[1].saved || '').localeCompare(a[1].saved || '')).slice(0, 4);
  const ro = roster(u.team).sort((a, b) => a.pos === b.pos ? (rating(b) ?? -1) - (rating(a) ?? -1) : a.pos > b.pos ? -1 : 1);
  const opts = sel => D.teams.slice().sort((a, b) => a.name < b.name ? -1 : 1).map(t => `<option value="${t.id}" ${sel === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('');
  return title('Game day', 'Pick the opponent and mark who\'s out. You get a game plan, a lineup built for it, and an opponent report.') +
  `<div class="card" style="margin-bottom:18px"><div class="row" style="gap:14px 22px"><label class="small muted row" style="gap:8px">Our team <select id="lteam">${opts(u.team)}</select></label><label class="small muted row" style="gap:8px">Opponent <select id="lopp">${opts(u.opp)}</select></label><button class="btn pri" id="lsave" style="margin-left:auto">Save game-day lineup</button></div></div>
  <div class="card ent" style="--c:${DC[o.div]}"><div class="row sp"><h3>The plan: ${esc(FOCUSL[focus])}</h3>${seg('gfocus', focus, Object.entries(FOCUSL))}</div><p style="margin:0">${why}${u.gfocus && u.gfocus !== sug ? ' <span class="muted">(You changed the focus.)</span>' : ''} Put ${shut ? `line ${shut.i + 1} (${shut.l.filter(Boolean).map(q => esc(last(q.p))).join(', ')})` : 'your best defensive line'} out against their top line of ${O.lines[0].filter(Boolean).map(q => esc(last(q.p))).join(', ')}.</p></div>
  <div class="row" style="align-items:flex-start;gap:18px;margin-top:18px"><div class="card" style="flex:1 1 240px;max-width:300px"><h3>Who's available?</h3><p class="small muted" style="margin:2px 0 6px">${u.out.size} out</p>
  ${ro.map(p => `<label class="row small" style="border-top:1px solid var(--line);padding:7px 0;gap:10px;flex-wrap:nowrap;cursor:pointer"><input type="checkbox" data-av="${p.id}" ${u.out.has(p.id) ? '' : 'checked'} style="width:17px;height:17px"><span style="flex:1">${esc(p.name)} <span class="muted">${p.role}</span></span><b>${fr(rating(p))}</b></label>`).join('')}</div>
  <div class="card" style="flex:999 1 480px"><div class="row sp"><h3>Lineup vs ${esc(o.name)}</h3><a class="btn" href="#lines">Open Lineup Optimizer</a></div>${L.lines.map((l, i) => unitHTML(l, i, 'F', 'today', focus)).join('')}${L.pairs.map((l, i) => unitHTML(l, i, 'D', 'today', focus)).join('')}
  <p class="small muted">Extras: ${L.spare.map(q => esc(q.p.name)).join(', ') || 'none'}.</p>
  ${saved.length ? `<h3 style="margin-top:14px">Saved lineups</h3>${saved.map(([k, v]) => `<div class="row sp small" style="border-top:1px solid var(--line);padding:8px 0"><span>${esc(v.saved)}${v.opp ? ' · vs ' + esc(T[v.opp]?.name || v.opp) : ''} · ${v.out?.length || 0} out</span><span class="row"><button class="btn" data-load="${esc(k)}">Load</button><button class="btn" data-del="${esc(k)}">Delete</button></span></div>`).join('')}` : ''}</div></div>
  ${sec(`Opponent report: ${esc(o.name)}`, `${record(o)} · ${ord(standings(o.div).findIndex(t => t.id === o.id) + 1)} in the ${esc(o.div)}`, '<button class="btn" id="ldl">Download report</button>')}
  <div class="grid g3"><div class="card"><h3 style="margin-bottom:10px">How they play</h3>${kvs([['Goals for/against', `${f2(ox.gfpg)} / ${f2(ox.gapg)} per game`], ['Shot share', p0(ox.sfp)], ['Power-play goals', `${f2(ox.ppg)} per game`], ['Penalty minutes', `${f1(o.pim / o.gp)} per game`], ['Last 5', last5]])}</div>
  <div class="card"><h3 style="margin-bottom:10px">Top threats</h3>${kvs(threats.map(p => [plink(p), `${p.pts} pts · ${f1(p.r.s)} shots/GP${p.gax >= 3 ? ' · <span class="org">running hot</span>' : p.gax <= -3 ? ' · <span class="blue">due</span>' : ''}`]))}</div>
  <div class="card"><h3 style="margin-bottom:10px">Goalies and shooters</h3>${kvs([['Their goalies', GKS.filter(g => g.team === u.opp && g.gp > 0).sort((a, b) => b.gp - a.gp).slice(0, 2).map(g => `${esc(last(g))} ${g.sv?.toFixed(3).replace(/^0/, '') ?? '–'}`).join(' · ') || '–'], ['Their top shooter', (q => q ? `${esc(q.name)} · ${f1(q.r.s)} shots/GP` : '–')(oro.filter(p => p.gp >= 8).sort((a, b) => b.r.s - a.r.s)[0])], ['Your top shooters', roster(u.team).filter(p => p.gp >= 8 && !u.out.has(p.id)).sort((a, b) => b.r.s - a.r.s).slice(0, 3).map(p => `${esc(last(p))} ${f1(p.r.s)}`).join(' · ')]])}</div></div>`;
};
after.lineup = () => {
  const u = ui.lineup;
  $('#lteam').onchange = e => { u.team = e.target.value; u.out = new Set(); route(); };
  $('#lopp').onchange = e => { u.opp = e.target.value; u.gfocus = null; route(); };
  document.querySelectorAll('[data-gfocus]').forEach(b => b.onclick = () => { u.gfocus = b.dataset.gfocus; rerender(); });
  document.querySelectorAll('[data-av]').forEach(c => c.onchange = () => { const id = +c.dataset.av; c.checked ? u.out.delete(id) : u.out.add(id); rerender(); });
  $('#lsave').onclick = async () => { const focus = u.gfocus || planFor(u.opp)[0], L = optimize(u.team, u.out, 'today', focus); await save('lineups', u.team + '-' + Date.now(), { team: u.team, opp: u.opp, focus, basis: 'today', out: [...u.out], lines: L.lines.map(a => a.filter(Boolean).map(q => q.p.id)), pairs: L.pairs.map(a => a.filter(Boolean).map(q => q.p.id)), saved: new Date().toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) }); toast('Lineup saved. ' + storeNote()); rerender(); };
  document.querySelectorAll('[data-load]').forEach(b => b.onclick = () => { const v = S.lineups[b.dataset.load]; if (v.opp) u.opp = v.opp; u.gfocus = v.focus || null; u.out = new Set(v.out || []); route(); });
  document.querySelectorAll('[data-del]').forEach(b => b.onclick = () => remove('lineups', b.dataset.del).then(rerender));
  $('#ldl').onclick = () => { const o = T[u.opp], ox = TT[u.opp], oro = roster(u.opp).sort((a, b) => b.pts - a.pts);
    download(`opponent-report-${o.city.replace(/\s+/g, '-')}.html`, `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Opponent report: ${esc(o.name)}</title><style>body{font:14px/1.5 Georgia,serif;max-width:760px;margin:30px auto}td,th{padding:4px 8px;border-bottom:1px solid #ddd;text-align:left}</style></head><body><p style="color:#888">NAHL Command Center · synthetic demo data</p><h1>${esc(o.name)}</h1><p>${record(o)} · ${o.pts} pts · GF/G ${f2(ox.gfpg)} · GA/G ${f2(ox.gapg)} · shot share ${p0(ox.sfp)} · PP goals/G ${f2(ox.ppg)} · FO% ${pc(ox.fo)}</p><h2>Skaters</h2><table><tr><th>Player</th><th>Pos</th><th>GP</th><th>G</th><th>A</th><th>PTS</th><th>Shots/GP</th><th>FO%</th></tr>${oro.map(p => `<tr><td>#${p.no} ${esc(p.name)}</td><td>${p.role}</td><td>${p.gp}</td><td>${p.g}</td><td>${p.a}</td><td>${p.pts}</td><td>${f1(p.r.s)}</td><td>${p.r.fo == null ? '' : pc(p.r.fo)}</td></tr>`).join('')}</table></body></html>`, 'text/html'); };
};

// ============ TEAM: decisions this week ============
function decisions(t) {
  if (!DEMO()) return decisionsReal(t);
  const none = new Set(), opt = optimize(t.id, none, 'added', 'balanced'), cur = currentLines(t.id, none, 'added');
  const gain = opt.strength - strength(cur.lines, cur.pairs, 'balanced');
  const moves = roster(t.id).filter(p => slotOf(cur, p.id) !== slotOf(opt, p.id) && (slotOf(cur, p.id) || slotOf(opt, p.id))).length;
  const F = roster(t.id).filter(p => p.pos === 'F' && rating(p) != null).sort((a, b) => rating(b) - rating(a));
  const buried = F.map((p, i) => ({ p, i })).filter(x => x.i < 6 && x.p.line >= 2)[0];
  const hv = roster(t.id).filter(p => p.delta >= 15).sort((a, b) => b.delta - a.delta)[0];
  const items = [['#1D4E89', 'Lines', moves ? `The optimizer would move <b>${moves}</b> players. Lineup strength goes from ${f1(opt.strength - gain)} to ${f1(opt.strength)}.` : 'No changes suggested. The current lines are the best the optimizer found.', '#lines', 'Open optimizer']];
  if (buried) items.push(['#5E4B8B', 'Ice time', `${plink(buried.p)} is the team's ${ord(buried.i + 1)}-rated forward but plays on line ${buried.p.line + 1}.`, '#player-' + buried.p.id, 'View player']);
  else if (hv) items.push(['#5E4B8B', 'Role', `${plink(hv)} rates ${rating(hv)} with the added stats but only ${rating(hv, 'nahl')} on today\'s stats. He does more than his points show. Think about a bigger defensive role.`, '#player-' + hv.id, 'View player']);
  items.push(['#0F766E', 'Next game', `Scout the next opponent and set the lineup.`, '#lineup', 'Open game day']);
  return `${sec('This week')}<div class="grid g3">${items.map(([c, lab, txt, href, b]) => `<div class="card ent" style="--c:${c}"><span class="tag" style="align-self:flex-start">${lab}</span><div>${txt}</div><div class="acts"><a class="btn" href="${href}">${b}</a></div></div>`).join('')}</div>`;
}

// ============ HOME ============
function decisionsReal(t) {
  const opt = optimize(t.id, new Set(), 'today', 'balanced'), l1 = opt.lines[0].filter(Boolean);
  const ro = roster(t.id), hot = ro.filter(p => p.gax >= 3).sort((a, b) => b.gax - a.gax)[0], cold = ro.filter(p => p.gax <= -3).sort((a, b) => a.gax - b.gax)[0];
  const items = [['#1D4E89', 'Lines', `The optimizer's top line: ${l1.map(q => esc(q.p.name)).join(', ')}.`, '#lines', 'Open optimizer']];
  const lead = ro.slice().sort((a, b) => b.pts - a.pts)[0], ybest = ro.filter(p => prospect(p) != null).sort((a, b) => prospect(b) - prospect(a))[0];
  if (lead) items.push(['#D9661F', 'Leader', `${plink(lead)} leads the team with ${lead.pts} points in ${lead.gp} games${ybest && ybest.id !== lead.id ? `. Top prospect on the roster: ${plink(ybest)} (prospect rating ${fr(prospect(ybest))})` : ''}.`, '#player-' + lead.id, 'View player']);
  items.push(['#0F766E', 'Next game', 'Scout the next opponent and set the lineup.', '#lineup', 'Open game day']);
  return `${sec('This week')}<div class="grid g3">${items.map(([c, lab, txt, href, b]) => `<div class="card ent" style="--c:${c}"><span class="tag" style="align-self:flex-start">${lab}</span><div>${txt}</div><div class="acts"><a class="btn" href="${href}">${b}</a></div></div>`).join('')}</div>`;
}
VIEWS.overview = () => {
  const mt = T[ui.myteam], mx = TT[mt.id], rated = D.players.filter(p => p.nahl);
  const opt = optimize(mt.id, new Set(), 'today', 'balanced'), l1 = opt.lines[0].filter(Boolean);
  const ro = roster(mt.id), hot = ro.filter(p => p.gax >= 3).sort((a, b) => b.gax - a.gax)[0], cold = ro.filter(p => p.gax <= -3).sort((a, b) => a.gax - b.gax)[0];
  const young = rated.filter(p => p.age != null && p.age <= 18 && prospect(p) != null).sort((a, b) => prospect(b) - prospect(a));
  const topD = rated.filter(p => p.pos === 'D' && prospect(p) != null).sort((a, b) => prospect(b) - prospect(a))[0], ptsL = D.players.slice().sort((a, b) => b.pts - a.pts)[0];
  const li = (c, txt, href, lab = 'Open') => `<li><span class="b" style="background:${c}"></span><span>${txt}</span><a href="${href}">${lab}</a></li>`;
  const pshots = sum(G, g => g.shotsRec) / G.length, onice = sum(G, g => g.oniceRec) / G.length;
  return title('NAHL Command Center', `Stats and tools for NAHL coaches making lineup calls, and for scouts deciding who's ready for the next level. Real NAHL stats through ${fmtDate(D.meta.dataDate)}: ${D.meta.games} games so far this season.`) +
  `<div class="card teambar"><div class="row sp" style="gap:12px 20px"><div><b style="font-size:17px">Your team</b><div class="small muted">Everything for teams (My team, Lineup Optimizer, Game day) follows this choice.</div></div>${teamSel(ui.myteam)}</div></div><div class="grid g2" style="margin-top:4px"><div class="card ent" style="--c:#C8102E"><div class="row sp"><h3 style="font-size:20px">For teams</h3><span class="tag">Coaches and GMs</span></div>
  <p style="margin:0">Set your lines, plan for each opponent, and see who's hot and who's cold.</p>
  ${kvs([['My team', `${tlink(mt.id)} · ${record(mt)} · ${ord(standings(mt.div).findIndex(z => z.id === mt.id) + 1)} in the ${esc(mt.div)}`], ['Top line', l1.map(q => esc(last(q.p))).join(' · ')], ['Watch', hot ? `${plink(hot)} is running hot` : cold ? `${plink(cold)} is due to heat up` : 'No big swings right now']])}
  <div class="acts"><a class="btn pri" href="#lines">Optimize lines</a><a class="btn" href="#lineup">Game day</a><a class="btn" href="#myteam">My team</a></div></div>
  <div class="card ent" style="--c:#1D4E89"><div class="row sp"><h3 style="font-size:20px">For scouts</h3><span class="tag">College and pro scouts</span></div>
  <p style="margin:0">Every skater with 8+ games gets a 0–100 prospect rating that looks past points. It projects scoring, games played and staying power, and adjusts for age so a 17-year-old isn't judged against 20-year-olds.</p>
  ${kvs([['Players rated', `${rated.length} skaters`], ['Prospect rating 95+', `${rated.filter(p => prospect(p) >= 95).length} players, adjusted for age`], ['Top prospect on defense', topD ? `${plink(topD)} · ${esc(T[topD.team].city)}` : '–']])}
  <div class="acts"><a class="btn pri" href="#players">Prospect board</a><a class="btn" href="#compare">Compare</a><a class="btn" href="#shortlist">Shortlist</a></div></div></div>
  ${sec('More stats than the NAHL keeps today', 'Some stats get recorded every game, some only at certain rinks, and some not at all. The numbers below are from this season\'s box scores.', '<a class="btn" href="#stats">See the stats we\'re adding</a>')}
  <div class="grid g3">${kpi('Recorded every game', 7, 'goals, assists, penalties, team shots, goalie saves and more')}${kpi('Recorded at some rinks', 2, `player shots add up in ${p0(pshots)} of games · plus/minus in ${p0(onice)}`, 'org')}${kpi('Not recorded yet', 7, 'blocks, hits, faceoffs, takeaways, giveaways, missed and blocked shots', 'blue')}</div>
  ${sec('Right now')}<div class="grid g2"><div class="card feed"><div class="row"><span class="dot" style="background:var(--red)"></span><h3>${esc(mt.name)}</h3></div><ul>
    ${li('var(--good)', `${record(mt)} · ${mt.pts} points · goal differential ${sgn(mt.gf - mt.ga)} · shot share ${p0(mx.sfp)}.`, '#myteam', 'My team')}
    ${hot ? li('var(--org)', `${esc(hot.name)} has ${shotTxt(hot)}. That rate probably won't last.`, '#player-' + hot.id) : ''}
    ${cold ? li('var(--blue)', `${esc(cold.name)} has ${shotTxt(cold)}. More should start going in.`, '#player-' + cold.id) : ''}
  </ul></div>
  <div class="card feed"><div class="row"><span class="dot" style="background:var(--blue)"></span><h3>For scouts</h3></div><ul>
    ${li('var(--blue)', `${esc(ptsL.name)} (${esc(T[ptsL.team].city)}) leads the league with ${ptsL.pts} points in ${ptsL.gp} games.`, '#player-' + ptsL.id)}
    ${young.slice(0, 2).map(p => li('var(--blue)', `${esc(p.name)} (${esc(T[p.team].city)}, ${p.pos}, age ${p.age}) has a prospect rating of ${fr(prospect(p))}.`, '#player-' + p.id)).join('')}
  </ul></div></div>`;
};
after.overview = () => bindTeamSel();
VIEWS.overviewOld = () => {
  const mt = T[ui.myteam], mx = TT[mt.id], rated = D.players.filter(p => p.full);
  const hidden = D.players.filter(p => p.delta >= 20), uncTop = D.players.filter(p => !p.commit && rating(p) >= 80);
  const opt = optimize(mt.id, new Set(), 'added', 'balanced'), cur = currentLines(mt.id, new Set(), 'added'), gain = opt.strength - strength(cur.lines, cur.pairs, 'balanced');
  const ro = roster(mt.id), hot = ro.filter(p => p.gax >= 3).sort((a, b) => b.gax - a.gax)[0], cold = ro.filter(p => p.gax <= -3).sort((a, b) => a.gax - b.gax)[0];
  const sc = D.players.filter(p => !p.commit && p.delta != null).sort((a, b) => b.delta - a.delta).slice(0, 2), topU = uncTop.sort((a, b) => rating(b) - rating(a)).slice(0, 2);
  const li = (c, txt, href, lab = 'Open') => `<li><span class="b" style="background:${c}"></span><span>${txt}</span><a href="${href}">${lab}</a></li>`;
  const pshots = sum(G, g => g.shotsRec) / G.length, onice = sum(G, g => g.oniceRec) / G.length;
  return title('NAHL Command Center', 'Stats and tools for NAHL coaches making lineup calls, and for scouts deciding who\'s ready for the next level.') +
  `<div class="grid g2" style="margin-top:4px"><div class="card ent" style="--c:#C8102E"><div class="row sp"><h3 style="font-size:20px">For teams</h3><span class="tag">Coaches and GMs</span></div>
  <p style="margin:0">Set your lines, plan for each opponent, and see who\'s hot, who\'s cold and who should be playing more.</p>
  ${kvs([['My team', `${tlink(mt.id)} · ${record(mt)}`], ['Lines', gain >= .5 ? `The optimizer suggests changes (${gainTxt(gain)})` : 'No big changes suggested'], ['Watch', hot ? `${plink(hot)} is running hot` : cold ? `${plink(cold)} is due to heat up` : 'No big swings this week']])}
  <div class="acts"><a class="btn pri" href="#lines">Optimize lines</a><a class="btn" href="#lineup">Game day</a><a class="btn" href="#myteam">My team</a></div></div>
  <div class="card ent" style="--c:#1D4E89"><div class="row sp"><h3 style="font-size:20px">For scouts</h3><span class="tag">College and pro scouts</span></div>
  <p style="margin:0">Every skater gets a 0–100 rating that looks past points. It projects scoring, games played and staying power, and flags players who are better than their numbers.</p>
  ${kvs([['Players rated', `${rated.length} skaters with 8+ games`], ['Uncommitted, 80+', `${uncTop.length} players`], ['Hidden value', `${hidden.length} players rate 20+ higher with added stats`]])}
  <div class="acts"><a class="btn pri" href="#players">Prospect board</a><a class="btn" href="#scouting">Hidden value</a><a class="btn" href="#compare">Compare</a></div></div></div>
  ${sec('More stats than the NAHL keeps today', 'Some stats get recorded every game, some only at certain rinks, and some not at all. We want to add the missing ones.', '<a class="btn" href="#stats">See the stats we\'re adding</a>')}
  <div class="grid g3">${kpi('Recorded every game', 7, 'goals, assists, penalties, team shots, goalie saves and more')}${kpi('Recorded at some rinks', 2, `player shots (${p0(pshots)} of games) · plus/minus (${p0(onice)})`, 'org')}${kpi('Not recorded yet', 7, 'blocks, hits, faceoffs, takeaways, giveaways, missed and blocked shots', 'blue')}</div>
  ${sec('This week')}<div class="grid g2"><div class="card feed"><div class="row"><span class="dot" style="background:var(--red)"></span><h3>${esc(mt.name)}</h3></div><ul>
    ${gain >= .5 ? li('var(--blue)', `The Lineup Optimizer has some line changes to look at (${gainTxt(gain)} strength).`, '#lines') : ''}
    ${hot ? li('var(--org)', `${esc(hot.name)} has ${shotTxt(hot)}. That rate probably won\'t last.`, '#player-' + hot.id) : ''}
    ${cold ? li('var(--blue)', `${esc(cold.name)} has ${shotTxt(cold)}. More should start going in.`, '#player-' + cold.id) : ''}
    ${li('var(--good)', `${record(mt)} · ${ord(standings(mt.div).findIndex(z => z.id === mt.id) + 1)} in the ${esc(mt.div)} · shot share ${p0(mx.sfp)}.`, '#teams', 'Standings')}
  </ul></div>
  <div class="card feed"><div class="row"><span class="dot" style="background:var(--blue)"></span><h3>For scouts</h3></div><ul>
    ${topU.map(p => li('var(--blue)', `${esc(p.name)} (${esc(p.team)}, ${p.role}, age ${p.age}) rates ${rating(p)} and is uncommitted.`, '#player-' + p.id)).join('')}
    ${sc.map(p => li('#5E4B8B', `${esc(p.name)} (${esc(p.team)}) goes from ${rating(p, 'nahl')} to ${rating(p)} when the added stats count.`, '#player-' + p.id)).join('')}
  </ul></div></div>`;
};

// ============ PROSPECT BOARD ============
VIEWS.players = () => { const u = ui.players;
  return title('Prospect board', `Every NAHL skater with a rating. The prospect rating adjusts for age, so a 17-year-old isn\'t judged against 20-year-olds; the current rating is how good he is right now. Players need 8 games to get a rating.`) +
  `<div class="card" style="margin-bottom:16px"><div class="row" style="gap:10px 14px"><input type="search" id="pq" placeholder="Search players" value="${esc(u.q)}" aria-label="Search players" style="flex:1 1 180px">
  <select id="ppos" aria-label="Position"><option value="">All positions</option><option value="F" ${u.pos === 'F' ? 'selected' : ''}>Forwards</option><option value="D" ${u.pos === 'D' ? 'selected' : ''}>Defensemen</option></select>
  <select id="pagesel" aria-label="Age"><option value="">Any age</option>${[17, 18, 19, 20].map(a => `<option value="${a}" ${+u.age === a ? 'selected' : ''}>${a} or younger</option>`).join('')}</select>
  <select id="pteam" aria-label="Team"><option value="">All teams</option>${D.teams.slice().sort((a, b) => a.name < b.name ? -1 : 1).map(t => `<option value="${t.id}" ${u.team === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></div>
  <div class="row sp" style="margin-top:12px"><div class="row" style="gap:8px"><span class="small muted">Show</span>${seg('pview', u.view, [['ratings', 'Ratings'], ['stats', 'Per game']])}</div><div class="row"><a class="btn" href="#compare" id="pcmp">Compare (${ui.compare.length})</a><button class="btn" id="pexp">Export CSV</button></div></div></div><div class="card scroll" id="ptable"></div>`; };
const PB = { ratings: [['name', 'Player', p => p.name, 0], ['team', 'Team', p => p.team, 0], ['role', 'Pos', p => p.role, 0], ['age', 'Age', p => p.age ?? -1, 1], ['gp', 'GP', p => p.gp, 1], ['g', 'G', p => p.g, 1], ['a', 'A', p => p.a, 1], ['pts', 'PTS', p => p.pts, 1], ['pr', 'Prospect', p => prospect(p) ?? -1, 1], ['rt', 'Current', p => rating(p) ?? -1, 1], ['proj', 'Proj. PTS/GP', p => p.nahl?.proj ?? -1, 1], ['home', 'Hometown', p => p.home || '', 0]],
  stats: [['name', 'Player', p => p.name, 0], ['team', 'Team', p => p.team, 0], ['role', 'Pos', p => p.role, 0], ['gp', 'GP', p => p.gp, 1], ['gpg', 'G/GP', p => p.r.g, 1], ['apg', 'A/GP', p => p.r.a, 1], ['ptspg', 'PTS/GP', p => p.r.pts, 1], ['s', 'Shots/GP', p => p.r.s, 1], ['pim', 'PIM/GP', p => p.r.pim, 1], ['pm', '+/-', p => p.pm, 1], ['pr', 'Prospect', p => prospect(p) ?? -1, 1]] };
after.players = () => {
  const u = ui.players;
  const draw = () => {
    const cols = PB[u.view]; if (!cols.find(c => c[0] === u.sort)) { u.sort = 'pr'; u.dir = -1; }
    const col = cols.find(c => c[0] === u.sort);
    let ps = D.players.filter(p => (!u.q || p.name.toLowerCase().includes(u.q.toLowerCase())) && (!u.team || p.team === u.team) && (!u.pos || p.pos === u.pos) && (!u.age || p.age <= +u.age) && (!u.commit || (u.commit === 'u' ? !p.commit : !!p.commit)) && p.gp >= u.min);
    ps.sort((a, b) => { const x = col[2](a), y = col[2](b); return (x < y ? -1 : x > y ? 1 : 0) * u.dir; });
    const pages = Math.max(1, Math.ceil(ps.length / 25)); u.page = Math.min(u.page, pages - 1);
    const cell = (p, c) => { const v = c[2](p); if (c[0] === 'name') return `<label class="row" style="gap:8px;flex-wrap:nowrap"><input type="checkbox" data-cmp="${p.id}" ${ui.compare.includes(p.id) ? 'checked' : ''} aria-label="Compare ${esc(p.name)}" style="width:16px;height:16px">${plink(p)}</label>`;
      if (c[0] === 'pr') return v < 0 ? '<span class="muted small">age n/a</span>' : `<b>${fr(v)}</b>`; if (c[0] === 'rt') return v < 0 ? '–' : fr(v); if (c[0] === 'proj') return v < 0 ? '–' : f2(v); if (c[0] === 'age') return v < 0 ? '–' : v; if (c[0] === 'pm') return sgn(v); if (c[0] === 'home') return `<span class="small">${esc(v)}</span>`; if (c[0] === 'commit') return p.commit ? `<span class="tag t-good">${esc(p.commit)}</span>` : '<span class="muted small">Uncommitted</span>';
      if (c[0] === 'fo') return p.r.fo == null ? '–' : pc(p.r.fo); if (c[0] === 'delta') return p.delta == null ? '–' : `<span class="${p.delta >= 20 ? 'vio' : ''}">${sgn(p.delta)}</span>`;
      if (['nahl', 'full'].includes(c[0])) return v < 0 ? '–' : c[0] === 'full' ? `<b>${v}</b>` : v; if (typeof v === 'number' && !Number.isInteger(v)) return f2(v); return esc(v); };
    const isAdd = k => ['s', 'bk', 'tk', 'h', 'fo'].includes(k);
    $('#ptable').innerHTML = `<table><thead><tr>${cols.map(c => `<th class="sort ${c[3] ? '' : 'l'}" data-k="${c[0]}" aria-sort="${u.sort === c[0] ? (u.dir > 0 ? 'ascending' : 'descending') : 'none'}">${c[1]}${u.sort === c[0] ? (u.dir > 0 ? ' ▲' : ' ▼') : ''}${isAdd(c[0]) ? '<span class="add">+</span>' : ''}</th>`).join('')}</tr></thead><tbody>
    ${ps.slice(u.page * 25, u.page * 25 + 25).map(p => `<tr>${cols.map((c, i) => `<td class="${i && !c[3] ? 'l' : ''}">${cell(p, c)}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${cols.length}" class="muted">No players match these filters.</td></tr>`}</tbody></table>
    <div class="row sp" style="margin-top:14px"><span class="small muted">${ps.length} players · page ${u.page + 1} of ${pages}</span><div class="row"><button class="btn" id="pprev" ${u.page ? '' : 'disabled'}>Previous</button><button class="btn" id="pnext" ${u.page < pages - 1 ? '' : 'disabled'}>Next</button></div></div>`;
    document.querySelectorAll('#ptable th.sort').forEach(th => th.onclick = () => { const k = th.dataset.k; u.dir = u.sort === k ? -u.dir : (cols.find(c => c[0] === k)[3] ? -1 : 1); u.sort = k; u.page = 0; draw(); });
    document.querySelectorAll('[data-cmp]').forEach(c => c.onchange = () => { const id = +c.dataset.cmp; ui.compare = c.checked ? [...ui.compare.filter(x => x !== id), id].slice(-3) : ui.compare.filter(x => x !== id); $('#pcmp').textContent = `Compare (${ui.compare.length})`; draw(); });
    $('#pprev').onclick = () => { u.page--; draw(); }; $('#pnext').onclick = () => { u.page++; draw(); };
    u._rows = ps;
  };
  document.querySelectorAll('[data-pview]').forEach(b => b.onclick = () => { u.view = b.dataset.pview; route(); });
  $('#pq').oninput = e => { u.q = e.target.value; u.page = 0; draw(); };
  [['#ppos', 'pos'], ['#pagesel', 'age'], ['#pteam', 'team']].forEach(([s, k]) => $(s).onchange = e => { u[k] = e.target.value; u.page = 0; draw(); });
  $('#pexp').onclick = () => { const cols = [...PB.ratings, ...PB.stats.slice(4, 10)]; download('prospect-board.csv', [cols.map(c => c[1]).join(',')].concat(u._rows.map(p => cols.map(c => { const v = c[2](p); return typeof v === 'number' ? (v < 0 && c[0] !== 'pm' ? '' : +v.toFixed(3)) : '"' + String(v).replace(/"/g, '""') + '"'; }).join(','))).join('\n'), 'text/csv'); };
  draw();
};

// ============ HIDDEN VALUE ============
VIEWS.scouting = () => {
  const u = ui.scout, list = D.players.filter(p => p.delta != null && (!u.pos || p.pos === u.pos) && (!u.unc || !p.commit) && p.delta >= u.min).sort((a, b) => b.delta - a.delta).slice(0, 30);
  return title('Hidden value', 'Players whose rating jumps once the added stats count. Going by points alone you\'d probably miss them, and they\'re the best argument for tracking more.') +
  `<div class="card" style="margin-bottom:16px"><div class="row" style="gap:12px 18px">${seg('spos', u.pos, [['', 'All'], ['F', 'Forwards'], ['D', 'Defensemen']])}<label class="small row" style="gap:6px"><input type="checkbox" id="sunc" ${u.unc ? 'checked' : ''} style="width:16px;height:16px"> Uncommitted only</label><label class="small muted row" style="gap:6px">Minimum gain <input type="number" id="smin" value="${u.min}" style="width:76px"></label></div></div>
  <div class="card scroll"><table><thead><tr><th class="l">Player</th><th>Age</th><th>PTS</th><th>Today's stats</th><th>With added</th><th>Gain</th><th class="l">Strengths</th></tr></thead><tbody>
  ${list.map(p => `<tr><td class="l">${plink(p)} <span class="muted small">${esc(p.team)} · ${p.role}</span></td><td>${p.age}</td><td>${p.pts}</td><td>${rating(p, 'nahl')}</td><td><b>${rating(p)}</b></td><td class="vio"><b>${sgn(p.delta)}</b></td><td class="l small">${strengths(prof(p, 'added'), 'added')}</td></tr>`).join('') || '<tr><td colspan="8" class="muted">No players match.</td></tr>'}</tbody></table></div>`;
};
after.scouting = () => {
  document.querySelectorAll('[data-spos]').forEach(b => b.onclick = () => { ui.scout.pos = b.dataset.spos; route(); });
  $('#sunc').onchange = e => { ui.scout.unc = e.target.checked; route(); };
  $('#smin').onchange = e => { ui.scout.min = +e.target.value || 0; route(); };
  document.querySelectorAll('[data-add]').forEach(b => b.onclick = async () => { await save('shortlist', b.dataset.add, { pid: +b.dataset.add, note: '', added: today() }); toast('Added to the shortlist.'); rerender(); });
};

// ============ SHORTLIST ============
VIEWS.shortlist = () => {
  const sl = Object.values(S.shortlist).map(s => ({ ...s, p: PL[s.pid] })).filter(s => s.p).sort((a, b) => (prospect(b.p) ?? 0) - (prospect(a.p) ?? 0));
  return title('Shortlist', `Players you\'re following and your notes on them. ${storeNote()}`) +
  `<div class="row" style="margin-bottom:14px"><button class="btn" id="slcmp" ${sl.length >= 2 ? '' : 'disabled'}>Compare top 3</button><button class="btn" id="slexp" ${sl.length ? '' : 'disabled'}>Export CSV</button></div>
  ${sl.length ? `<div class="grid g2">${sl.map(s => `<div class="card ent" style="--c:${DC[T[s.p.team].div]}"><div class="row sp"><h3>${plink(s.p)}</h3>${commitTag(s.p)}</div>
  ${kvs([['Team', `${tlink(s.p.team)} · ${s.p.role} · age ${s.p.age}`], ['Prospect rating', `<b>${fr(prospect(s.p))}</b> · current ${fr(rating(s.p))}`], ['Season', `${s.p.gp} GP · ${s.p.g} G · ${s.p.a} A`], ['Hometown', esc(s.p.home || '–')], ['Added', esc(s.added || '')]])}
  <textarea data-note="${s.pid}" rows="2" style="width:100%" placeholder="Scout note">${esc(s.note || '')}</textarea><div class="acts"><button class="btn" data-rm="${s.pid}">Remove</button></div></div>`).join('')}</div>` : '<div class="card"><p class="muted" style="margin:0">No players yet. Add them from a player page.</p></div>'}`;
};
after.shortlist = () => {
  document.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => remove('shortlist', b.dataset.rm).then(rerender));
  document.querySelectorAll('[data-note]').forEach(t => t.onchange = () => { const s = S.shortlist[t.dataset.note]; save('shortlist', t.dataset.note, { ...s, note: t.value.slice(0, 1000) }); toast('Note saved.'); });
  $('#slcmp').onclick = () => { ui.compare = Object.values(S.shortlist).map(s => PL[s.pid]).filter(Boolean).sort((a, b) => (rating(b) ?? 0) - (rating(a) ?? 0)).slice(0, 3).map(p => p.id); go('compare'); };
  $('#slexp').onclick = () => download('shortlist.csv', ['Player,Team,Pos,Age,GP,PTS,Rating,Hometown,Note'].concat(Object.values(S.shortlist).map(s => { const p = PL[s.pid]; return p ? [`"${p.name}"`, p.team, p.role, p.age, p.gp, p.pts, rating(p) ?? '', `"${p.home || ''}"`, `"${(s.note || '').replace(/"/g, '""')}"`].join(',') : ''; })).join('\n'), 'text/csv');
};

// ============ COMPARE ============
VIEWS.compare = () => {
  ui.compare = ui.compare.filter(id => PL[id]);
  if (!ui.compare.length) ui.compare = D.players.filter(p => p.nahl && p.pos === 'D').sort((a, b) => rating(b) - rating(a) || b.pts - a.pts).slice(0, 2).map(p => p.id);
  const ps = ui.compare.map(id => PL[id]).filter(Boolean);
  const rows = [['Prospect rating (age-adjusted)', p => prospect(p), v => v == null ? '–' : `<b>${fr(v)}</b>`, 0], ['Current rating', p => rating(p), fr, 0], ['Projected points per game', p => p.nahl?.proj, f2, 0], ['Projected games (of 60)', p => p.nahl?.gp, v => v == null ? '–' : Math.round(v), 0], ['Chance of staying in the league', p => p.nahl?.pStay, v => v == null ? '–' : ord(v) + ' pct', 0],
    ['Goals per game', p => p.r.g, f2, 0, 'g'], ['Assists per game', p => p.r.a, f2, 0, 'a'], ['Points per game', p => p.r.pts, f2, 0, 'pts'], ['Shots per game', p => p.r.s, f2, 0, 's'], ['Penalty minutes per game', p => p.r.pim, f2, 0, 'pim'], ['Plus/minus per game', p => p.r.pm, f2, 0, 'pm']];
  const opts = D.players.filter(p => p.gp >= 8).sort((a, b) => a.name < b.name ? -1 : 1);
  return title('Compare players', 'Put up to three players side by side. Small numbers show where he ranks at his position.') +
  `<div class="card" style="margin-bottom:18px"><div class="row">${[0, 1, 2].map(i => `<select data-ci="${i}" aria-label="Player ${i + 1}" style="flex:1 1 200px"><option value="">${i < 2 ? 'Choose a player' : 'Add a third player'}</option>${opts.map(p => `<option value="${p.id}" ${ps[i]?.id === p.id ? 'selected' : ''}>${esc(p.name)} · ${esc(p.team)} · ${p.role}</option>`).join('')}</select>`).join('')}</div></div>
  ${ps.length ? `<div class="grid ${ps.length === 3 ? 'g3' : 'g2'}">${ps.map(p => `<div class="card ent" style="--c:${DC[T[p.team].div]}"><div class="row sp"><h3>${plink(p)}</h3>${commitTag(p)}</div><div class="small muted">${esc(T[p.team].name)} · #${p.no} · ${p.role} · age ${p.age} · ${p.gp} GP</div></div>`).join('')}</div>
  <div class="card scroll" style="margin-top:18px"><table><thead><tr><th class="l"></th>${ps.map(p => `<th>${esc(last(p))}</th>`).join('')}</tr></thead><tbody>${rows.map(([l, f, fm, add, k]) => { const vals = ps.map(f), best = k === 'gv' ? Math.min(...vals.filter(v => v != null)) : Math.max(...vals.filter(v => v != null)); return `<tr><td class="l">${l}${add ? ADD : ''}</td>${ps.map((p, i) => { const v = vals[i], pp = k ? pctile(p, k) : null; return `<td class="${v != null && v === best && ps.length > 1 ? 'blue' : ''}">${fm(v)}${pp != null ? ` <span class="muted small">${ord(k === 'gv' ? 100 - pp : pp)}</span>` : ''}</td>`; }).join('')}</tr>`; }).join('')}</tbody></table>
  <p class="small muted" style="margin:10px 0 0">Blue = best of the group. Small numbers are percentiles at his position.</p></div>` : '<div class="card muted">Choose players to compare.</div>'}`;
};
after.compare = () => document.querySelectorAll('[data-ci]').forEach(s => s.onchange = () => { const a = [0, 1, 2].map(i => +document.querySelector(`[data-ci="${i}"]`).value).filter(Boolean); ui.compare = [...new Set(a)]; route(); });

// ============ STATS WE'RE ADDING ============
VIEWS.stats = () => {
  const RG = DATA.real.games, pshots = sum(RG, g => g.shotsRec) / RG.length, onice = sum(RG, g => g.oniceRec) / RG.length;
  const moved = D.players.filter(p => p.delta != null && Math.abs(p.delta) >= 10).length, rated = D.players.filter(p => p.delta != null).length;
  let spots = 0, total = 0; D.teams.forEach(t => { const a = optimize(t.id, new Set(), 'today', 'balanced'), b = optimize(t.id, new Set(), 'added', 'balanced'); roster(t.id).forEach(p => { const x = slotOf(a, p.id), y = slotOf(b, p.id); if (x || y) { total++; if (x !== y) spots++; } }); });
  const every = [['Goals and assists', 'Every game'], ['Power-play and shorthanded goals', 'Every game'], ['Penalty minutes', 'Every game'], ['Team shots on goal', 'Every game'], ['Goalie saves and goals against', 'Every game'], ['Game-winning goals', 'Every game'], ['Wins, losses, overtime', 'Every game']];
  const add = [['Shot attempts and missed shots', 'Phase 1', 'How much a player drives play, not just what goes in', 'Shot volume is one of the best predictors of future scoring'],
    ['Blocked shots', 'Phase 1', 'Who actually defends. Helps build shutdown lines and pairs', 'Shows which D are actually defending'],
    ['Hits', 'Phase 1', 'Energy-line roles and physical matchups', 'How he handles the physical game'],
    ['Faceoffs won and lost', 'Phase 1', 'Which center takes the key draws', 'A center skill that never shows up in points'],
    ['Shots by player, every game', 'Phase 1', 'Hot and cold streaks at every rink, not just some', 'Whether his scoring is skill or luck'],
    ['Takeaways', 'Phase 2', 'Who wins the puck back', 'Hockey sense and anticipation'],
    ['Giveaways', 'Phase 2', 'Who\'s turning the puck over', 'Decisions with the puck under pressure']];
  return title("Stats we're adding", 'The NAHL keeps the basics every game. A couple of stats only get recorded at some rinks, and a lot of what shows a player\'s real value isn\'t recorded at all. We\'re proposing one trained tracker per game to fill those gaps.') +
  `<div class="grid g3"><div class="card ent" style="--c:#17693A"><h3>Recorded every game</h3><p class="small muted" style="margin:0">What the NAHL publishes today.</p><ul style="margin:0;padding-left:18px;line-height:1.8">${every.map(([a]) => `<li>${a}</li>`).join('')}</ul></div>
  <div class="card ent" style="--c:#D9661F"><h3>Recorded at some rinks</h3><p class="small muted" style="margin:0">Scorekeepers don't always fill these in. Real numbers from this season's ${RG.length} NAHL box scores.</p>${kvs([['Shots by player', `complete in <b>${p0(pshots)}</b> of games`], ['Plus/minus', `on-ice players in <b>${p0(onice)}</b> of games`]])}<p class="small muted" style="margin:0">Games with missing data are left out, not counted as zero. <a href="#quality">See which rinks</a></p></div>
  <div class="card ent" style="--c:#1D4E89"><h3>Not recorded yet ${ADD}</h3><p class="small muted" style="margin:0">Logged live by one tracker per game.</p><ul style="margin:0;padding-left:18px;line-height:1.8">${add.map(([a, ph]) => `<li>${a} <span class="muted small">· ${ph}</span></li>`).join('')}</ul></div></div>
  ${sec('What changes when we add them', 'Based on the demo league.')}
  <div class="grid g3">${kpi('Ratings that move 10+ points', moved, `of ${rated} rated players`, 'blue')}${kpi('Hidden-value players', D.players.filter(p => p.delta >= 20).length, 'rate 20+ higher with added stats', 'vio')}${kpi('Lineup spots that change', p0(spots / total), 'across all 36 teams with the added stats')}</div>
  ${sec('What each one tells you')}
  <div class="card scroll"><table><thead><tr><th class="l">Stat</th><th class="l">For teams</th><th class="l">For scouts</th><th class="l">When</th></tr></thead><tbody>${add.map(([a, ph, t, s]) => `<tr><td class="l"><b>${a}</b></td><td class="l">${t}</td><td class="l">${s}</td><td class="l"><span class="tag ${ph === 'Phase 1' ? 't-blue' : ''}">${ph}</span></td></tr>`).join('')}</tbody></table></div>
  ${sec('How we\'d collect them')}<div class="grid g3"><div class="card"><h3>One tracker per game</h3><p class="small muted" style="margin:6px 0 12px">Tablet app. Tap the player, then the event. Shot counts get checked against the official total each period.</p><a class="btn" href="#tracker">See the tracker app</a></div>
  <div class="card"><h3>Checked for accuracy</h3><p class="small muted" style="margin:6px 0 12px">Weekly video checks with a 95% accuracy target, plus checks for rinks that count high or low.</p><a class="btn" href="#quality">Data quality</a></div>
  <div class="card"><h3>Rolled out in phases</h3><p class="small muted" style="margin:6px 0 12px">Start with one division, then the whole league, then on-ice data for line chemistry.</p><a class="btn" href="#setup">Rollout plan</a></div></div>`;
};

// ============ PLAY DEMO steps ============
function tourSteps() {
  const dl = p => p.full && p.nahl ? p.full.rating - p.nahl.rating : -999, hv = DATA.demo.players.filter(p => p.pos === 'D').sort((a, b) => dl(b) - dl(a))[0];
  return [['overview', 'What this is', 'A tool for NAHL teams making decisions during the season, and for scouts looking at NAHL players for the next level.'],
    ['myteam', 'Your team', 'Your record, how you stack up in the division and league, ratings for the whole roster, and what to look at this week.'],
    ['lines', 'The Lineup Optimizer', 'Builds lines and D pairs from the roster using the stats the NAHL keeps today, with the reason for each spot.'],
    ['lineup', 'Game day', 'Pick the opponent and who\'s out. You get a game plan, a lineup, matchups and an opponent report.'],
    ['players', 'The prospect board', 'Every NAHL skater with a rating. Filter by position, age and team.'],
    ['stats', 'The stats we\'re adding', 'What the NAHL keeps now, what only some rinks keep, and what we want to add. From here on the pages use a made-up demo league, because the added stats don\'t exist yet.'],
    ['demolines', 'Lines with added stats', 'The same optimizer on the demo league. Flip between today\'s stats and the added stats to see how many spots change.'],
    ['scouting', 'Hidden value', 'Players who are better than their points. Their rating jumps once blocks, takeaways and faceoffs count.'],
    [`player-${hv.id}`, 'Two ratings', `${hv.name} rates ${hv.nahl.rating} with today\'s stats and ${hv.full.rating} with the added stats. The page shows where the difference comes from.`]];
}
}
