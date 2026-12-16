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

// ============ state ============
let D, T = {}, PL = {}, GKS = [], G = [], byP = {}, byG = {}, TT = {}, LG = {}, DIVS = [], PCT = {};
let db = null, dl = null;
const S = { shortlist: {}, lineups: {}, issues: {}, tracked: {}, feedback: {}, settings: { pilot: {} } };
const DC = { Central: '#C8102E', East: '#1D4E89', Midwest: '#0F766E', Mountain: '#B7791F', South: '#6B4FA0' };
const ui = { players: { q: '', team: '', pos: '', sort: 'full', dir: -1, page: 0, min: 8 }, lineup: { team: null, opp: null, out: new Set() },
  scout: { pos: 'D', min: 15 }, studio: { pid: null, tpl: 'points' }, tracker: { gid: null, side: 'home', per: 1, pid: null }, teamsDiv: '' };

// ============ load ============
fetch('data.json').then(r => r.json()).then(d => { D = d; derive(); route(); connect(); })
  .catch(() => { $('#view').innerHTML = '<div class="card">Could not load the league data file (data.json).</div>'; });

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
    const tr = k => sum(ps, p => p.tr[k]);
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
    p.r = { g: p.g / g, a: p.a / g, pts: p.pts / g, pim: p.pim / g, pm: p.pmGp ? p.pm / p.pmGp : null, s: t.s / g, att: (t.s + t.ms + t.ab) / g, bk: t.bk / g, h: t.h / g, tk: t.tk / g, gv: t.gv / g,
      fo: t.fw + t.fl >= 50 ? t.fw / (t.fw + t.fl) : null };
  });
  const shp = {}; ['F', 'D'].forEach(pos => { const ps = D.players.filter(p => p.pos === pos); shp[pos] = sum(ps, p => p.g) / Math.max(1, sum(ps, p => p.tr.s)); });
  LG.shp = shp;
  D.players.forEach(p => { p.xg = p.tr.s * shp[p.pos]; p.gax = p.g - p.xg; p.delta = p.full && p.nahl ? p.full.rating - p.nahl.rating : null; });
  ['F', 'D'].forEach(pos => {
    const ps = D.players.filter(p => p.pos === pos && p.gp >= 8);
    PCT[pos] = {};
    Object.keys(ps[0].r).forEach(k => { PCT[pos][k] = ps.map(p => p.r[k]).filter(v => v != null).sort((a, b) => a - b); });
  });
  $('#divnav').innerHTML = DIVS.map(d => `<a href="#division-${d.toLowerCase()}" data-r="division-${d.toLowerCase()}"><span class="dot" style="background:${DC[d]}"></span>${esc(d)}</a>`).join('');
}
const pctile = (p, k) => { const a = PCT[p.pos]?.[k], v = p.r[k]; if (!a || v == null) return null; let lo = 0; while (lo < a.length && a[lo] < v) lo++; return Math.round(100 * lo / a.length); };
const rating = (p, k = 'full') => p[k]?.rating ?? null;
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
  const base = h.split('-')[0];
  document.querySelectorAll('.side a').forEach(a => a.classList.toggle('on', a.dataset.r === base || a.dataset.r === h || (base === 'team' && a.dataset.r === 'teams') || (base === 'player' && a.dataset.r === 'players')));
  const v = VIEWS[base] || VIEWS.overview;
  $('#view').innerHTML = v(h.slice(base.length + 1));
  $('#crumb').innerHTML = 'NAHL / <b>' + esc(CRUMB[base] ? CRUMB[base](h.slice(base.length + 1)) : 'Overview') + '</b>';
  after[base]?.(h.slice(base.length + 1));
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
function ratingCell(p) { const n = rating(p, 'nahl'), f = rating(p); return n == null ? '<span class="muted">–</span>' : `<span class="muted">${n}</span> → <b class="${f - n >= 15 ? 'blue' : ''}">${f}</b>`; }
function statusOf(p) {
  const out = [];
  if (p.commit) out.push(`<span class="tag t-good">${esc(p.commit)}</span>`);
  if (p.delta >= 20) out.push('<span class="tag t-vio">Hidden value</span>');
  if (p.gax >= 3) out.push('<span class="tag t-org">Running hot</span>');
  if (p.gax <= -3) out.push('<span class="tag t-blue">Due to heat up</span>');
  return out.join(' ');
}
const divTeams = d => D.teams.filter(t => t.div === d);

// ============ OVERVIEW ============
VIEWS.overview = () => {
  const shotsRec = sum(G, g => g.shotsRec) / G.length;
  const openIssues = Object.values(S.issues).filter(i => i.status !== 'Fixed').length;
  const hidden = D.players.filter(p => p.delta >= 20);
  const wk = weekBox();
  const divCard = d => {
    const st = standings(d), ps = D.players.filter(p => T[p.team].div === d), top = ps.slice().sort((a, b) => b.pts - a.pts)[0];
    const hv = ps.filter(p => p.delta != null).sort((a, b) => b.delta - a.delta)[0];
    const cov = sum(divTeams(d), t => TT[t.id].homeShotsRec) / divTeams(d).length;
    const gap = divTeams(d).filter(t => TT[t.id].homeShotsRec < .6);
    return `<div class="card ent" style="--c:${DC[d]}"><div class="row sp"><h3 style="font-size:20px">${esc(d)}</h3><span class="tag">${st.length} teams</span></div>
    ${kvs([['Leader', `${tlink(st[0].id)} · ${st[0].pts} pts`], ['Top scorer', `${plink(top)} · ${top.pts} pts`], ['Hidden value', hv ? `${plink(hv)} · ${sgn(hv.delta)} with tracked stats` : '–'], ['Shot coverage', `${p0(cov)} of home games${gap.length ? ` · <span class="org">${gap.length} rink${gap.length > 1 ? 's need' : ' needs'} attention</span>` : ''}`]])}
    <div class="acts"><a class="btn pri" href="#division-${d.toLowerCase()}">Open division</a><a class="btn" href="#lineup">Build a lineup</a></div></div>`;
  };
  const gaps = D.teams.filter(t => TT[t.id].homeShotsRec < .6);
  const hot = D.players.filter(p => p.gax >= 4).sort((a, b) => b.gax - a.gax).slice(0, 2), cold = D.players.filter(p => p.gax <= -4).sort((a, b) => a.gax - b.gax).slice(0, 2);
  const streak = D.teams.map(t => { let n = 0; for (const g of TT[t.id].games.slice().reverse()) { const h = g.home === t.id; if ((h ? g.hg : g.ag) > (h ? g.ag : g.hg)) n++; else break; } return { t, n }; }).sort((a, b) => b.n - a.n)[0];
  const potw = Object.entries(wk.w).sort((a, b) => (b[1].g + b[1].a) - (a[1].g + a[1].a))[0];
  const li = (c, txt, href, lab = 'Open') => `<li><span class="b" style="background:${c}"></span><span>${txt}</span><a href="${href}">${lab}</a></li>`;
  return title('Welcome back.', `Week of ${fmtDate(wk.s0)}–${fmtDate(D.meta.dataDate)} · ${wk.n} games this week, ${D.meta.games} this season. Official stats and tracked stats are kept side by side, and missing data stays missing.`) +
  `<div class="grid g2">${kpi('Games played', D.meta.games, `${D.teams.length} teams in ${DIVS.length} divisions`)}${kpi('Player shots fully recorded', p0(shotsRec), `of games · target 95% · ${gaps.length} rinks below 60%`, 'org')}${kpi('Hidden-value players', hidden.length, 'rate 20+ points higher with tracked stats')}${kpi('Open data issues', openIssues, openIssues ? '<a href="#quality">Review in data quality</a>' : 'Nothing waiting')}</div>
  ${sec('Divisions', 'Each division at a glance. Leaders and scorers are official stats; hidden value uses tracked stats.')}
  <div class="grid g2">${DIVS.map(divCard).join('')}</div>
  ${sec('Since you last looked', 'New findings, data problems and stories, newest first.')}
  <div class="grid g2"><div class="card feed"><div class="row"><span class="dot" style="background:var(--red)"></span><h3>League office</h3></div><ul>
    ${gaps.slice(0, 3).map(t => li('var(--org)', `${esc(t.name)}: player shots recorded in ${p0(TT[t.id].homeShotsRec)} of home games.`, '#quality', 'Fix')).join('')}
    ${potw ? li('var(--blue)', `Player of the week: ${esc(PL[potw[0]].name)}, ${potw[1].g} G and ${potw[1].a} A in ${potw[1].gp} games.`, '#studio') : ''}
  </ul></div>
  <div class="card feed"><div class="row"><span class="dot" style="background:var(--blue)"></span><h3>Teams and players</h3></div><ul>
    ${streak.n >= 3 ? li('var(--good)', `${esc(streak.t.name)} have won ${streak.n} straight.`, '#team-' + streak.t.id.toLowerCase()) : ''}
    ${hot.map(p => li('var(--org)', `${esc(p.name)} (${esc(p.team)}) is running hot: ${p.g} goals on ${p.tr.s} shots.`, '#player-' + p.id)).join('')}
    ${cold.map(p => li('var(--blue)', `${esc(p.name)} (${esc(p.team)}) is due to heat up: ${p.g} goals on ${p.tr.s} shots.`, '#player-' + p.id)).join('')}
  </ul></div></div>`;
};

// ============ DIVISION ============
VIEWS.division = name => {
  const d = DIVS.find(x => x.toLowerCase() === name); if (!d) return '<div class="card">Division not found.</div>';
  const st = standings(d), ps = D.players.filter(p => T[p.team].div === d && p.gp >= 8);
  const top = ps.slice().sort((a, b) => b.pts - a.pts).slice(0, 5);
  const lead = (lab, k, fm) => { const p = ps.filter(x => x.r[k] != null).sort((a, b) => b.r[k] - a.r[k])[0]; return [lab, `${plink(p)} · ${esc(p.team)} · <b>${fm(p.r[k])}</b>`]; };
  return title(`${esc(d)} division`, `${st.length} teams · standings, leaders and data coverage. Points: 2 per win, 1 per overtime or shootout loss.`) +
  `<div class="card scroll"><table><thead><tr><th>Team</th><th>GP</th><th>Record</th><th>PTS</th><th>GD</th><th>Shot share</th><th>Shots recorded</th></tr></thead><tbody>
  ${st.map((t, i) => `<tr><td><span class="muted">${i + 1}</span>&nbsp; ${tlink(t.id)}</td><td>${t.gp}</td><td>${record(t)}</td><td><b>${t.pts}</b></td><td>${sgn(t.gf - t.ga)}</td><td>${p0(TT[t.id].sfp)}</td><td class="${TT[t.id].homeShotsRec < .6 ? 'org' : ''}">${p0(TT[t.id].homeShotsRec)}</td></tr>`).join('')}</tbody></table></div>
  <div class="grid g2" style="margin-top:18px"><div class="card"><h3>Scoring leaders</h3><table><thead><tr><th>Player</th><th>GP</th><th>G</th><th>A</th><th>PTS</th></tr></thead><tbody>${top.map(p => `<tr><td>${plink(p)} <span class="muted small">${esc(p.team)}</span></td><td>${p.gp}</td><td>${p.g}</td><td>${p.a}</td><td><b>${p.pts}</b></td></tr>`).join('')}</tbody></table></div>
  <div class="card"><h3 style="margin-bottom:12px">Tracked leaders, per game</h3>${kvs([lead('Shots on goal', 's', f2), lead('Shot attempts', 'att', f2), lead('Faceoff %', 'fo', pc), lead('Blocked shots', 'bk', f2), lead('Hits', 'h', f2)])}</div></div>`;
};

// ============ TEAMS ============
VIEWS.teams = () => title('Teams', 'Every team with its record, shot share and how complete its data is. Pick a team for its full command center.') +
  `<div class="row" style="margin-bottom:14px">${['', ...DIVS].map(d => `<button class="btn ${ui.teamsDiv === d ? 'pri' : ''}" data-div="${d}">${d || 'All divisions'}</button>`).join('')}</div>
  <div class="card scroll"><table><thead><tr><th>Team</th><th>Division</th><th>Record</th><th>PTS</th><th>Goals for/against</th><th>Shot share</th><th>Faceoff %</th><th>Shots recorded</th></tr></thead><tbody>
  ${standings(ui.teamsDiv).map(t => { const x = TT[t.id]; return `<tr><td>${tlink(t.id)}</td><td><span class="row" style="gap:6px;justify-content:flex-end"><span class="dot" style="background:${DC[t.div]}"></span>${esc(t.div)}</span></td><td>${record(t)}</td><td><b>${t.pts}</b></td><td>${t.gf} / ${t.ga}</td><td>${p0(x.sfp)}</td><td>${pc(x.fo)}</td><td class="${x.homeShotsRec < .6 ? 'org' : ''}">${p0(x.homeShotsRec)}</td></tr>`; }).join('')}</tbody></table></div>
  <p class="small muted">Faceoff % is a tracked stat. Shots recorded = share of the team's home games where player shots add up to the official team total.</p>`;
after.teams = () => document.querySelectorAll('[data-div]').forEach(b => b.onclick = () => { ui.teamsDiv = b.dataset.div; route(); });

VIEWS.team = id => {
  const t = T[(id || '').toUpperCase()]; if (!t) return '<div class="card">Team not found.</div>';
  const x = TT[t.id], ro = roster(t.id).sort((a, b) => (rating(b) ?? -1) - (rating(a) ?? -1));
  const divs = divTeams(t.div), dv = k => sum(divs, z => TT[z.id][k]) / divs.length;
  const pos = standings(t.div).findIndex(z => z.id === t.id) + 1;
  const last = x.games.slice(-10);
  const res = g => { const home = g.home === t.id, gf = home ? g.hg : g.ag, ga = home ? g.ag : g.hg, sf = home ? g.hs : g.as_, sa = home ? g.as_ : g.hs; return { r: gf > ga ? 'W' : (g.ot ? 'OTL' : 'L'), s: `${gf}-${ga}`, sh: sf / (sf + sa), opp: home ? g.away : g.home }; };
  const hot = ro.filter(p => p.gax >= 3).sort((a, b) => b.gax - a.gax)[0], cold = ro.filter(p => p.gax <= -3).sort((a, b) => a.gax - b.gax)[0], hid = ro.filter(p => p.delta != null).sort((a, b) => b.delta - a.delta)[0];
  const cmp = [['Goals for', 'gfpg', f2], ['Goals against', 'gapg', f2, 1], ['Shots on goal', 'sfpg', f1], ['Shots against', 'sapg', f1, 1], ['Power-play goals', 'ppg', f2], ['Faceoff % (tracked)', 'fo', pc], ['Blocked shots (tracked)', 'bk', f1], ['Hits (tracked)', 'h', f1]];
  const lines = [0, 1, 2, 3].map(l => ro.filter(p => p.pos === 'F' && p.line === l)).filter(a => a.length);
  const pairs = [0, 1, 2].map(l => ro.filter(p => p.pos === 'D' && p.line === l)).filter(a => a.length);
  const gk = GKS.filter(g => g.team === t.id);
  const read = (c, lab, txt) => `<div class="card ent" style="--c:${c}"><span class="tag" style="align-self:flex-start">${lab}</span><div>${txt}</div></div>`;
  return `<div class="row" style="gap:10px;margin-bottom:6px"><span class="dot" style="background:${DC[t.div]}"></span><span class="muted small">${esc(t.div)} division · ${ord(pos)} place</span></div>` +
  title(esc(t.name), `${record(t)} · ${t.pts} points in ${t.gp} games. Ratings combine official and tracked stats; on-ice results arrive with phase 2.`) +
  `<div class="grid g4">${kpi('Points %', x.ptsp.toFixed(3).replace(/^0/, ''), `${ord(rank(t.id, 'ptsp'))} in the league`)}${kpi('Goal differential', sgn(x.gd), `${t.gf} for · ${t.ga} against`, x.gd >= 0 ? 'blue' : 'org')}${kpi('Shot share', p0(x.sfp), `${ord(rank(t.id, 'sfp'))} of ${D.teams.length}`)}${kpi('Faceoff %', pc(x.fo), `tracked · ${ord(rank(t.id, 'fo'))} of ${D.teams.length}`)}</div>
  ${sec('What the stats are saying')}<div class="grid g3">${hot ? read('var(--orgbar,#D9661F)', 'Likely to cool off', `${plink(hot)} has ${hot.g} goals on ${hot.tr.s} shots; his shots suggest about ${Math.round(hot.xg)}.`) : ''}${cold ? read('#1D4E89', 'Due to heat up', `${plink(cold)} has ${cold.g} goals on ${cold.tr.s} shots; his shots suggest about ${Math.round(cold.xg)}.`) : ''}${hid && hid.delta > 0 ? read('#5E4B8B', 'Hidden value', `${plink(hid)} rates ${rating(hid)} with tracked stats and ${rating(hid, 'nahl')} on official stats alone.`) : ''}</div>
  ${sec('Form and comparison')}<div class="grid g2" style="align-items:start"><div class="card"><h3>Last ${last.length} games</h3><p class="small muted" style="margin:2px 0 16px">Bar height = our share of shots on goal; the dashed line is 50%.</p>
  <div style="display:grid;grid-template-columns:repeat(10,minmax(0,1fr));gap:8px;align-items:end;height:120px;border-bottom:1px solid var(--line);position:relative"><div style="position:absolute;left:0;right:0;bottom:60px;border-top:1px dashed var(--mut);opacity:.5"></div>${last.map(g => { const r = res(g); return `<div title="${esc(r.s)} vs ${esc(r.opp)}" style="height:${Math.round(r.sh * 120)}px;background:${r.sh >= .5 ? 'var(--blue)' : 'var(--line)'};border-radius:5px 5px 0 0"></div>`; }).join('')}</div>
  <div style="display:grid;grid-template-columns:repeat(10,minmax(0,1fr));gap:8px;text-align:center;font-size:12px;margin-top:8px">${last.map(g => { const r = res(g); return `<div><b class="${r.r === 'W' ? 'blue' : 'org'}">${r.r}</b><br>${r.s}</div>`; }).join('')}</div></div>
  <div class="card scroll"><h3>Per game vs the division and league</h3><table style="margin-top:8px"><thead><tr><th></th><th>${esc(t.city)}</th><th>${esc(t.div)}</th><th>League</th><th>Rank</th></tr></thead><tbody>${cmp.map(([l, k, fm, asc]) => { const r = rank(t.id, k, asc); return `<tr><td>${l}</td><td><b>${fm(x[k])}</b></td><td class="muted">${fm(dv(k))}</td><td class="muted">${fm(sum(D.teams, z => TT[z.id][k]) / D.teams.length)}</td><td class="${r <= 10 ? 'blue' : r >= 27 ? 'org' : ''}">${ord(r)}</td></tr>`; }).join('')}</tbody></table></div></div>
  ${sec('Roster', 'Rating 0–100 within position: official stats only → with tracked stats.', `<a class="btn" href="#lineup" id="tolineup">Build lineup</a>`)}
  <div class="card scroll"><table class="stack"><thead><tr><th>Player</th><th>Pos</th><th>GP</th><th>G-A-PTS</th><th>Shots/GP</th><th>Rating</th><th class="l">Status</th></tr></thead><tbody>
  ${ro.map(p => `<tr><td>${plink(p)} <span class="muted small">#${p.no}</span></td><td>${p.role}</td><td>${p.gp}</td><td>${p.g}-${p.a}-<b>${p.pts}</b></td><td>${f1(p.r.s)}</td><td>${ratingCell(p)}</td><td class="l">${statusOf(p)}</td></tr>`).join('')}</tbody></table></div>
  ${sec('Lines, goalies and data')}<div class="grid g3"><div class="card"><h3 style="margin-bottom:10px">Lines and pairs</h3>${kvs([...lines.map((a, i) => [`Line ${i + 1}`, a.map(p => esc(p.name.split(' ')[1])).join(' · ')]), ...pairs.map((a, i) => [`Pair ${i + 1}`, a.map(p => esc(p.name.split(' ')[1])).join(' · ')])])}</div>
  <div class="card"><h3 style="margin-bottom:10px">Goalies</h3>${kvs(gk.map(g => [`#${g.no} ${esc(g.name.split(' ')[1])}`, `${g.gp} GP · ${g.sv == null ? '–' : g.sv.toFixed(3).replace(/^0/, '')} SV% · ${f2(g.gaa)} GAA`]))}</div>
  <div class="card"><h3 style="margin-bottom:10px">Data at this rink</h3>${kvs([['Player shots', p0(x.homeShotsRec) + ' of home games'], ['On-ice players', p0(x.homeOnice) + ' of home games'], ['Tracker accuracy', pc(t.trackerAcc)], ['Rink bias', f2(x.rinkBias)], ['College commits', ro.filter(p => p.commit).length]])}</div></div>`;
};
after.team = id => { const e = $('#tolineup'); if (e) e.onclick = () => { ui.lineup.team = (id || '').toUpperCase(); ui.lineup.out = new Set(); }; };

// ============ PLAYERS ============
const PCOLS = { official: [['name', 'Player', p => p.name, 0], ['team', 'Team', p => p.team, 0], ['role', 'Pos', p => p.role, 0], ['gp', 'GP', p => p.gp, 1], ['g', 'G', p => p.g, 1], ['a', 'A', p => p.a, 1], ['pts', 'PTS', p => p.pts, 1], ['pm', '+/-', p => p.pm, 1], ['nahl', 'Rating', p => rating(p, 'nahl') ?? -1, 1]],
  tracked: [['name', 'Player', p => p.name, 0], ['team', 'Team', p => p.team, 0], ['role', 'Pos', p => p.role, 0], ['s', 'Shots/GP', p => p.r.s, 1], ['att', 'Attempts/GP', p => p.r.att, 1], ['bk', 'Blocks/GP', p => p.r.bk, 1], ['h', 'Hits/GP', p => p.r.h, 1], ['fo', 'FO%', p => p.r.fo ?? -1, 1], ['full', 'Rating', p => rating(p) ?? -1, 1]] };
VIEWS.players = () => { const u = ui.players; u.view ||= 'official';
  return title('Players and ratings', `${D.players.length} skaters. Switch between official stats and tracked stats; each view shows the rating built from it. Ratings use the NHL-trained model and need 8+ games.`) +
  `<div class="card" style="margin-bottom:16px"><div class="row"><div class="row" style="gap:6px"><button class="btn ${u.view === 'official' ? 'pri' : ''}" data-view="official">Official stats</button><button class="btn ${u.view === 'tracked' ? 'pri' : ''}" data-view="tracked">Tracked stats</button></div>
  <input type="search" id="pq" placeholder="Search players" value="${esc(u.q)}" aria-label="Search players" style="flex:1 1 200px">
  <select id="pteam" aria-label="Team"><option value="">All teams</option>${D.teams.slice().sort((a, b) => a.name < b.name ? -1 : 1).map(t => `<option value="${t.id}" ${u.team === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select>
  <select id="ppos" aria-label="Position"><option value="">All positions</option><option value="F" ${u.pos === 'F' ? 'selected' : ''}>Forwards</option><option value="D" ${u.pos === 'D' ? 'selected' : ''}>Defensemen</option></select>
  <button class="btn" id="pexp">Export CSV</button></div></div><div class="card scroll" id="ptable"></div>`; };
after.players = () => {
  const u = ui.players;
  const draw = () => {
    const cols = PCOLS[u.view]; if (!cols.find(c => c[0] === u.sort)) { u.sort = u.view === 'official' ? 'pts' : 'full'; u.dir = -1; }
    const col = cols.find(c => c[0] === u.sort);
    let ps = D.players.filter(p => (!u.q || p.name.toLowerCase().includes(u.q.toLowerCase())) && (!u.team || p.team === u.team) && (!u.pos || p.pos === u.pos) && p.gp >= u.min);
    ps.sort((a, b) => { const x = col[2](a), y = col[2](b); return (x < y ? -1 : x > y ? 1 : 0) * u.dir; });
    const pages = Math.max(1, Math.ceil(ps.length / 25)); u.page = Math.min(u.page, pages - 1);
    const cell = (p, c) => { const v = c[2](p); if (c[0] === 'name') return plink(p); if (c[0] === 'fo') return p.r.fo == null ? '–' : pc(p.r.fo); if (['nahl', 'full'].includes(c[0])) return v < 0 ? '–' : `<b>${v}</b>`; if (c[0] === 'pm') return p.pmGp ? sgn(v) : '–'; if (typeof v === 'number' && !Number.isInteger(v)) return f2(v); return esc(v); };
    $('#ptable').innerHTML = `<table><thead><tr>${cols.map(c => `<th class="sort ${c[3] ? '' : 'l'}" data-k="${c[0]}" aria-sort="${u.sort === c[0] ? (u.dir > 0 ? 'ascending' : 'descending') : 'none'}">${c[1]}${u.sort === c[0] ? (u.dir > 0 ? ' ▲' : ' ▼') : ''}</th>`).join('')}</tr></thead><tbody>
    ${ps.slice(u.page * 25, u.page * 25 + 25).map(p => `<tr>${cols.map((c, i) => `<td class="${i && !c[3] ? 'l' : ''}">${cell(p, c)}</td>`).join('')}</tr>`).join('')}</tbody></table>
    <div class="row sp" style="margin-top:14px"><span class="small muted">${ps.length} players · page ${u.page + 1} of ${pages}</span><div class="row"><button class="btn" id="pprev" ${u.page ? '' : 'disabled'}>Previous</button><button class="btn" id="pnext" ${u.page < pages - 1 ? '' : 'disabled'}>Next</button></div></div>`;
    document.querySelectorAll('#ptable th.sort').forEach(th => th.onclick = () => { const k = th.dataset.k; u.dir = u.sort === k ? -u.dir : (cols.find(c => c[0] === k)[3] ? -1 : 1); u.sort = k; u.page = 0; draw(); });
    $('#pprev').onclick = () => { u.page--; draw(); }; $('#pnext').onclick = () => { u.page++; draw(); };
    u._rows = ps;
  };
  document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => { u.view = b.dataset.view; route(); });
  $('#pq').oninput = e => { u.q = e.target.value; u.page = 0; draw(); };
  $('#pteam').onchange = e => { u.team = e.target.value; u.page = 0; draw(); };
  $('#ppos').onchange = e => { u.pos = e.target.value; u.page = 0; draw(); };
  $('#pexp').onclick = () => { const cols = [...PCOLS.official, ...PCOLS.tracked.slice(3)]; download('players.csv', [cols.map(c => c[1]).join(',')].concat(u._rows.map(p => cols.map(c => { const v = c[2](p); return typeof v === 'number' ? (v < 0 && c[0] !== 'pm' ? '' : +v.toFixed(3)) : '"' + String(v).replace(/"/g, '""') + '"'; }).join(','))).join('\n'), 'text/csv'); };
  draw();
};

VIEWS.player = id => {
  const p = PL[+id]; if (!p) return '<div class="card">Player not found.</div>';
  const t = T[p.team], n = p.nahl, f = p.full, inList = !!S.shortlist[p.id];
  const stats = [['Goals', 'g', f2, 0], ['Assists', 'a', f2, 0], ['Points', 'pts', f2, 0], ['Penalty minutes', 'pim', f2, 0], ['Plus/minus', 'pm', f2, 0], ['Shots on goal', 's', f2, 1], ['Shot attempts', 'att', f2, 1], ['Blocked shots', 'bk', f2, 1], ['Hits', 'h', f2, 1], ['Takeaways', 'tk', f2, 1], ['Giveaways (fewer is better)', 'gv', f2, 1], ['Faceoff %', 'fo', pc, 1]];
  const comps = f ? D.players.filter(q => q.id !== p.id && q.pos === p.pos && q.full).sort((a, b) => Math.abs(a.full.rating - f.rating) + 3 * Math.abs(a.r.pts - p.r.pts) + Math.abs(a.r.bk - p.r.bk) - (Math.abs(b.full.rating - f.rating) + 3 * Math.abs(b.r.pts - p.r.pts) + Math.abs(b.r.bk - p.r.bk))).slice(0, 3) : [];
  const log = byP[p.id].slice().sort((a, b) => b[0] - a[0]).slice(0, 8), gm = Object.fromEntries(G.map(g => [g.id, g]));
  const part = (lab, a, b) => `<div style="margin-bottom:16px"><div class="row sp small"><b>${lab}</b><span class="muted">${a == null ? '–' : ord(a)} → <b style="color:var(--ink)">${b == null ? '–' : ord(b)}</b></span></div><div style="margin-top:6px">${meter(a ?? 0, 'var(--line)')}</div><div style="margin-top:4px">${meter(b ?? 0)}</div></div>`;
  return `<div class="row" style="gap:10px;margin-bottom:6px"><span class="dot" style="background:${DC[t.div]}"></span><span class="muted small">${tlink(p.team)} · #${p.no} · ${p.role === 'D' ? 'Defense' : p.role === 'C' ? 'Center' : 'Wing'} · age ${p.age}</span></div>` +
  title(esc(p.name), `${p.gp} games · ${p.g} goals, ${p.a} assists, ${p.pts} points. ${statusOf(p)}`) +
  `<div class="grid g3">${kpi('Rating, official stats', n?.rating ?? '–', 'NAHL stats only')}${kpi('Rating, with tracked stats', f?.rating ?? '–', 'NHL-trained model', 'blue')}${kpi('What tracking adds', p.delta == null ? '–' : sgn(p.delta), 'points of rating', p.delta >= 15 ? 'vio' : p.delta <= -15 ? 'org' : '')}</div>
  <div class="row" style="margin:16px 0 0"><button class="btn ${inList ? '' : 'pri'}" id="slbtn">${inList ? 'On shortlist · remove' : 'Add to scouting shortlist'}</button><button class="btn" id="pdl">Export scout profile</button></div>
  ${f ? `${sec('How the rating is built')}<div class="grid g2"><div class="card"><p class="small muted" style="margin:0 0 14px">Percentile among ${p.pos === 'D' ? 'defensemen' : 'forwards'} for each next-season projection. Gray = official stats only, blue = with tracked stats.</p>
  ${part('Projected scoring', n.pPts, f.pPts)}${part('Projected games played', n.pGp, f.pGp)}${part('Chance of staying in the league', n.pStay, f.pStay)}</div>
  <div class="card"><h3 style="margin-bottom:12px">Next-season projection</h3>${kvs([['Points per game', `<b>${f2(Math.max(0, f.proj * .82))}–${f2(f.proj * 1.18)}</b> <span class="muted">(official-only model: ${f2(n.proj)})</span>`], ['Games played', `<b>${Math.max(0, Math.round(f.gp - 7))}–${Math.min(60, Math.round(f.gp + 7))}</b> of 60`], ['Stay-in-league', `${ord(f.pStay)} percentile at his position`], ['Shooting read', `${p.g} goals on ${p.tr.s} shots; his shots suggest ${f1(p.xg)}. ${p.gax >= 3 ? '<b class="org">Running hot.</b>' : p.gax <= -3 ? '<b class="blue">Due to heat up.</b>' : 'In line.'}`], ['Comparable', comps.map(q => `<a href="#player-${q.id}">${esc(q.name)}</a> (${q.full.rating})`).join(', ')]])}</div></div>` : '<div class="card" style="margin-top:18px">Ratings need 8+ games played.</div>'}
  ${sec('Per game, with position percentile', 'Gray bars are official stats; blue bars are tracked stats.')}
  <div class="card"><div class="grid g2" style="gap:12px 36px">${stats.map(([l, k, fm, tr]) => { let pp = pctile(p, k); if (k === 'gv' && pp != null) pp = 100 - pp; return `<div style="display:grid;grid-template-columns:minmax(0,1fr) 56px minmax(0,1fr) 42px;gap:12px;align-items:center" class="small"><span>${l}</span><b style="text-align:right">${p.r[k] == null ? '–' : fm(p.r[k])}</b>${meter(pp ?? 0, tr ? '' : 'var(--mut)')}<span class="muted" style="text-align:right">${pp == null ? '–' : ord(pp)}</span></div>`; }).join('')}</div></div>
  ${sec('Recent games')}<div class="card scroll"><table><thead><tr><th>Date</th><th class="l">Opponent</th><th>G</th><th>A</th><th>Shots</th><th>Blocks</th><th>Hits</th><th>+/-</th></tr></thead><tbody>
  ${log.map(b => { const g = gm[b[0]], home = g.home === p.team; return `<tr><td>${fmtDate(g.date)}</td><td class="l">${home ? 'vs' : '@'} ${esc(T[home ? g.away : g.home].city)}</td><td>${b[2]}</td><td>${b[3]}</td><td>${b[4]}</td><td>${b[7]}</td><td>${b[8]}</td><td>${g.oniceRec ? sgn(b[14]) : '<span class="muted">n/r</span>'}</td></tr>`; }).join('')}</tbody></table></div>`;
};
after.player = id => {
  const p = PL[+id]; if (!p) return;
  $('#slbtn').onclick = async () => { if (S.shortlist[p.id]) await remove('shortlist', p.id); else { await save('shortlist', String(p.id), { pid: p.id, note: '', added: today() }); toast('Added to the shortlist. ' + storeNote()); } rerender(); };
  $('#pdl').onclick = () => download(`${p.name.replace(/\s+/g, '-')}-scout-profile.html`, profileHTML(p), 'text/html');
};
function profileHTML(p) {
  const t = T[p.team];
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(p.name)} scout profile</title><style>body{font:15px/1.5 system-ui;max-width:720px;margin:40px auto;color:#14171C}td{padding:4px 10px;border-bottom:1px solid #ddd}</style></head><body>
  <p style="color:#888">NAHL Command Center · synthetic demo data · ${esc(D.meta.dataDate)}</p><h1>${esc(p.name)}</h1><p>#${p.no} · ${esc(p.role)} · ${esc(t.name)} · age ${p.age}${p.commit ? ' · ' + esc(p.commit) : ''}</p>
  <h2>Rating</h2><p>Official stats only: <b>${p.nahl?.rating ?? '–'}</b> · With tracked stats: <b>${p.full?.rating ?? '–'}</b> (0–100 within position, NHL-trained model)</p>
  <h2>Season</h2><table>${[['GP', p.gp], ['Goals', p.g], ['Assists', p.a], ['Points', p.pts], ['Shots/GP (tracked)', f2(p.r.s)], ['Shot attempts/GP', f2(p.r.att)], ['Blocks/GP', f2(p.r.bk)], ['Hits/GP', f2(p.r.h)], ['Takeaways/GP', f2(p.r.tk)], ['Giveaways/GP', f2(p.r.gv)], ['Faceoff %', p.r.fo == null ? '–' : pc(p.r.fo)]].map(([a, b]) => `<tr><td>${a}</td><td><b>${b}</b></td></tr>`).join('')}</table>
  ${p.full ? `<h2>Projection</h2><p>Next-season points per game ${f2(p.full.proj * .82)}–${f2(p.full.proj * 1.18)}; projected games ${Math.round(p.full.gp)} of 60.</p>` : ''}</body></html>`;
}

// ============ SCOUTING ============
VIEWS.scouting = () => {
  const u = ui.scout, list = D.players.filter(p => p.delta != null && (!u.pos || p.pos === u.pos) && p.delta >= u.min).sort((a, b) => b.delta - a.delta).slice(0, 25);
  const sl = Object.values(S.shortlist).map(s => ({ ...s, p: PL[s.pid] })).filter(s => s.p);
  return title('Scouting', 'Players the official box score undervalues: their rating jumps once tracked stats count. Add them to the shared shortlist with notes.') +
  `<div class="row" style="margin-bottom:14px">${[['D', 'Defensemen'], ['F', 'Forwards'], ['', 'All']].map(([k, l]) => `<button class="btn ${u.pos === k ? 'pri' : ''}" data-spos="${k}">${l}</button>`).join('')}<label class="small muted row" style="gap:6px">Minimum gain <input type="number" id="smin" value="${u.min}" style="width:80px"></label></div>
  <div class="grid g2" style="align-items:start"><div class="card scroll"><h3>Hidden value</h3><p class="small muted" style="margin:2px 0 8px">Gain = rating with tracked stats − rating on official stats.</p><table><thead><tr><th>Player</th><th>PTS</th><th>Rating</th><th>Gain</th><th></th></tr></thead><tbody>
  ${list.map(p => `<tr><td>${plink(p)} <span class="muted small">${esc(p.team)} · ${p.role}</span></td><td>${p.pts}</td><td>${ratingCell(p)}</td><td class="vio"><b>${sgn(p.delta)}</b></td><td>${S.shortlist[p.id] ? '<span class="small muted">Listed</span>' : `<button class="btn" data-add="${p.id}">Add</button>`}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">No players match.</td></tr>'}</tbody></table></div>
  <div class="card"><div class="row sp"><h3>Shortlist (${sl.length})</h3><button class="btn" id="slexp" ${sl.length ? '' : 'disabled'}>Export CSV</button></div><p class="small muted" style="margin:2px 0 8px">${storeNote()}</p>
  ${sl.map(s => `<div style="border-top:1px solid var(--line);padding:12px 0"><div class="row sp"><span>${plink(s.p)} <span class="muted small">${esc(s.p.team)} · ${s.p.role} · rating ${rating(s.p) ?? '–'}</span></span><button class="btn" data-rm="${s.pid}">Remove</button></div>
  <textarea data-note="${s.pid}" rows="2" style="width:100%;margin-top:8px" placeholder="Scout note">${esc(s.note || '')}</textarea></div>`).join('') || '<p class="muted">No players yet. Add them from the list or a player page.</p>'}</div></div>`;
};
after.scouting = () => {
  document.querySelectorAll('[data-spos]').forEach(b => b.onclick = () => { ui.scout.pos = b.dataset.spos; route(); });
  $('#smin').onchange = e => { ui.scout.min = +e.target.value || 0; route(); };
  document.querySelectorAll('[data-add]').forEach(b => b.onclick = async () => { await save('shortlist', b.dataset.add, { pid: +b.dataset.add, note: '', added: today() }); rerender(); });
  document.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => remove('shortlist', b.dataset.rm).then(rerender));
  document.querySelectorAll('[data-note]').forEach(t => t.onchange = () => { const s = S.shortlist[t.dataset.note]; save('shortlist', t.dataset.note, { ...s, note: t.value.slice(0, 1000) }); toast('Note saved.'); });
  const sl = $('#slexp'); if (sl) sl.onclick = () => download('shortlist.csv', ['Player,Team,Pos,GP,PTS,Rating official,Rating full,Note'].concat(Object.values(S.shortlist).map(s => { const p = PL[s.pid]; return p ? [p.name, p.team, p.role, p.gp, p.pts, rating(p, 'nahl') ?? '', rating(p) ?? '', (s.note || '').replace(/"/g, '""')].map((v, i) => i === 0 || i === 7 ? `"${v}"` : v).join(',') : ''; })).join('\n'), 'text/csv');
};

// ============ LINEUP & MATCHUP ============
function buildLineup(tid, out) {
  const ro = roster(tid).filter(p => !out.has(p.id) && p.gp > 0), score = p => rating(p) ?? rating(p, 'nahl') ?? 0;
  const C = ro.filter(p => p.role === 'C').sort((a, b) => score(b) - score(a)), W = ro.filter(p => p.pos === 'F' && p.role !== 'C').sort((a, b) => score(b) - score(a)), Dd = ro.filter(p => p.pos === 'D').sort((a, b) => score(b) - score(a));
  while (C.length < 4 && W.length) C.push(W.pop());
  return { lines: [0, 1, 2, 3].map(i => [C[i], W[2 * i], W[2 * i + 1]].filter(Boolean)), pairs: [0, 1, 2].map(i => [Dd[2 * i], Dd[2 * i + 1]].filter(Boolean)), spare: [...C.slice(4), ...W.slice(8), ...Dd.slice(6)] };
}
function why(p) { const keys = [['s', 'shot volume'], ['bk', 'blocks'], ['h', 'hits'], ['tk', 'takeaways'], ['fo', 'faceoffs'], ['pts', 'scoring'], ['a', 'playmaking']]; return keys.map(([k, l]) => ({ l, v: pctile(p, k) })).filter(x => x.v != null).sort((a, b) => b.v - a.v).slice(0, 2).map(x => `${x.l} ${ord(x.v)} pct`).join(', '); }
VIEWS.lineup = () => {
  const u = ui.lineup; if (!u.team || !T[u.team]) u.team = 'HPI'; if (!u.opp || u.opp === u.team) u.opp = D.teams.find(t => t.id !== u.team && t.div === T[u.team].div).id;
  const L = buildLineup(u.team, u.out), ro = roster(u.team).sort((a, b) => a.pos === b.pos ? (rating(b) ?? -1) - (rating(a) ?? -1) : a.pos > b.pos ? -1 : 1);
  const o = T[u.opp], ox = TT[u.opp], oro = roster(u.opp), threats = oro.slice().sort((a, b) => b.pts - a.pts).slice(0, 4);
  const ourC = roster(u.team).filter(p => p.role === 'C' && p.r.fo != null && !u.out.has(p.id)).sort((a, b) => b.r.fo - a.r.fo), theirC = oro.filter(p => p.role === 'C' && p.r.fo != null).sort((a, b) => b.r.fo - a.r.fo);
  const last5 = ox.games.slice(-5).map(g => { const h = g.home === u.opp, gf = h ? g.hg : g.ag, ga = h ? g.ag : g.hg; return `<span class="tag ${gf > ga ? 't-blue' : 't-org'}">${gf > ga ? 'W' : g.ot ? 'OTL' : 'L'} ${gf}-${ga}</span>`; }).join(' ');
  const saved = Object.entries(S.lineups).filter(([k, v]) => v.team === u.team).sort((a, b) => (b[1].saved || '').localeCompare(a[1].saved || '')).slice(0, 4);
  const opts = sel => D.teams.slice().sort((a, b) => a.name < b.name ? -1 : 1).map(t => `<option value="${t.id}" ${sel === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('');
  const unit = (lab, a, extra = '') => `<div style="border-top:1px solid var(--line);padding:14px 0"><div class="row sp"><b>${lab}</b><div class="chips">${a.map(p => `<span class="chip">#${p.no} ${esc(p.name)} <b>${rating(p) ?? '–'}</b></span>`).join('')}</div></div><div class="small muted" style="margin-top:6px">${a.map(p => `${esc(p.name.split(' ')[1])}: ${why(p)}`).join(' · ')}${extra}</div></div>`;
  return title('Lineups and matchups', 'Mark who is available and the lineup rebuilds from the ratings, with a reason for every slot. Phase 1 is ratings-based; line chemistry needs on-ice tracking (phase 2).') +
  `<div class="card" style="margin-bottom:18px"><div class="row"><label class="small muted row" style="gap:8px">Our team <select id="lteam">${opts(u.team)}</select></label><label class="small muted row" style="gap:8px">Opponent <select id="lopp">${opts(u.opp)}</select></label><button class="btn pri" id="lsave" style="margin-left:auto">Save lineup</button></div></div>
  <div class="row" style="align-items:flex-start;gap:18px"><div class="card" style="flex:1 1 260px;max-width:330px"><h3>Who's available?</h3><p class="small muted" style="margin:2px 0 6px">${u.out.size} out</p>
  ${ro.map(p => `<label class="row small" style="border-top:1px solid var(--line);padding:8px 0;gap:10px;flex-wrap:nowrap;cursor:pointer"><input type="checkbox" data-av="${p.id}" ${u.out.has(p.id) ? '' : 'checked'} style="width:18px;height:18px"><span style="flex:1">${esc(p.name)} <span class="muted">${p.role}</span></span><b>${rating(p) ?? '–'}</b></label>`).join('')}</div>
  <div class="card" style="flex:999 1 480px"><h3>Recommended lineup vs ${esc(o.name)}</h3>${L.lines.map((a, i) => unit(`Line ${i + 1}`, a, i === 0 ? '. Start against their top line.' : '')).join('')}${L.pairs.map((a, i) => unit(`Pair ${i + 1}`, a)).join('')}
  <p class="small muted">Spares: ${L.spare.map(p => esc(p.name)).join(', ') || 'none'}.</p>
  ${saved.length ? `<h3 style="margin-top:14px">Saved lineups</h3>${saved.map(([k, v]) => `<div class="row sp small" style="border-top:1px solid var(--line);padding:8px 0"><span>${esc(v.saved)} · vs ${esc(T[v.opp]?.name || v.opp)} · ${v.out?.length || 0} out</span><span class="row"><button class="btn" data-load="${esc(k)}">Load</button><button class="btn" data-del="${esc(k)}">Delete</button></span></div>`).join('')}` : ''}</div></div>
  ${sec(`Opponent report: ${esc(o.name)}`, `${record(o)} · ${ord(standings(o.div).findIndex(t => t.id === o.id) + 1)} in the ${esc(o.div)}`, '<button class="btn" id="ldl">Download report</button>')}
  <div class="grid g3"><div class="card"><h3 style="margin-bottom:10px">How they play</h3>${kvs([['Goals for/against', `${f2(ox.gfpg)} / ${f2(ox.gapg)} per game`], ['Shot share', p0(ox.sfp)], ['Power-play goals', `${f2(ox.ppg)} per game`], ['Faceoff %', pc(ox.fo)], ['Last 5', last5]])}</div>
  <div class="card"><h3 style="margin-bottom:10px">Top threats</h3>${kvs(threats.map(p => [plink(p), `${p.pts} pts · ${f1(p.r.s)} shots/GP${p.gax >= 3 ? ' · <span class="org">running hot</span>' : p.gax <= -3 ? ' · <span class="blue">due</span>' : ''}`]))}</div>
  <div class="card"><h3 style="margin-bottom:10px">Faceoff plan</h3>${kvs([['Their best', theirC[0] ? `${esc(theirC[0].name)} · ${pc(theirC[0].r.fo)}` : '–'], ...ourC.slice(0, 3).map((p, i) => [i ? 'Option' : 'DZ draws', `<b>${esc(p.name)}</b> · ${pc(p.r.fo)}`]), ['Their goalies', GKS.filter(g => g.team === u.opp).map(g => `${esc(g.name.split(' ')[1])} ${g.sv?.toFixed(3).replace(/^0/, '') ?? '–'}`).join(' · ')]])}</div></div>`;
};
after.lineup = () => {
  const u = ui.lineup;
  $('#lteam').onchange = e => { u.team = e.target.value; u.out = new Set(); route(); };
  $('#lopp').onchange = e => { u.opp = e.target.value; route(); };
  document.querySelectorAll('[data-av]').forEach(c => c.onchange = () => { const id = +c.dataset.av; c.checked ? u.out.delete(id) : u.out.add(id); rerender(); });
  $('#lsave').onclick = async () => { const L = buildLineup(u.team, u.out); const id = u.team + '-' + Date.now(); await save('lineups', id, { team: u.team, opp: u.opp, out: [...u.out], lines: L.lines.map(a => a.map(p => p.id)), pairs: L.pairs.map(a => a.map(p => p.id)), saved: new Date().toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) }); toast('Lineup saved. ' + storeNote()); rerender(); };
  document.querySelectorAll('[data-load]').forEach(b => b.onclick = () => { const v = S.lineups[b.dataset.load]; u.opp = v.opp; u.out = new Set(v.out || []); route(); });
  document.querySelectorAll('[data-del]').forEach(b => b.onclick = () => remove('lineups', b.dataset.del).then(rerender));
  $('#ldl').onclick = () => { const o = T[u.opp], ox = TT[u.opp], oro = roster(u.opp).sort((a, b) => b.pts - a.pts);
    download(`opponent-report-${o.city.replace(/\s+/g, '-')}.html`, `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Opponent report: ${esc(o.name)}</title><style>body{font:14px/1.5 system-ui;max-width:760px;margin:30px auto}td,th{padding:4px 8px;border-bottom:1px solid #ddd;text-align:left}</style></head><body><p style="color:#888">NAHL Command Center · synthetic demo data</p><h1>${esc(o.name)}</h1><p>${record(o)} · ${o.pts} pts · GF/G ${f2(ox.gfpg)} · GA/G ${f2(ox.gapg)} · shot share ${p0(ox.sfp)} · PP goals/G ${f2(ox.ppg)} · FO% ${pc(ox.fo)}</p><h2>Skaters</h2><table><tr><th>Player</th><th>Pos</th><th>GP</th><th>G</th><th>A</th><th>PTS</th><th>Shots/GP</th><th>FO%</th></tr>${oro.map(p => `<tr><td>#${p.no} ${esc(p.name)}</td><td>${p.role}</td><td>${p.gp}</td><td>${p.g}</td><td>${p.a}</td><td>${p.pts}</td><td>${f1(p.r.s)}</td><td>${p.r.fo == null ? '' : pc(p.r.fo)}</td></tr>`).join('')}</table></body></html>`, 'text/html'); };
};

// ============ DATA QUALITY ============
const OWNERS = ['Hockey operations', 'League statistician', 'Team scorer', 'Tracker coordinator', 'Communications'];
VIEWS.quality = () => {
  const rows = D.teams.map(t => ({ t, x: TT[t.id] })).sort((a, b) => a.x.homeShotsRec - b.x.homeShotsRec);
  const flag = r => { const f = []; if (r.x.homeShotsRec < .9) f.push(['Player shots missing', 't-org']); if (r.x.homeOnice < .9) f.push(['On-ice players missing', 't-org']); if (r.t.trackerAcc < .95) f.push(['Tracker below 95%', 't-vio']); if (r.x.rinkBias && Math.abs(r.x.rinkBias - 1) > .08) f.push(['Rink bias', 't-blue']); return f; };
  const issues = Object.entries(S.issues).sort((a, b) => (a[1].status === 'Fixed') - (b[1].status === 'Fixed') || (b[1].created || '').localeCompare(a[1].created || ''));
  const flagged = rows.filter(r => flag(r).length);
  return title('Data quality', 'Tell a weak result from a measurement problem. Every gap is flagged and left out of leaderboards, never counted as zero; open an issue and assign it to an owner.') +
  `<div class="grid g4">${kpi('Player shots complete', p0(sum(G, g => g.shotsRec) / G.length), 'of games · target 95%', 'org')}${kpi('On-ice players recorded', p0(sum(G, g => g.oniceRec) / G.length), 'of games')}${kpi('Tracker accuracy', pc(sum(D.teams, t => t.trackerAcc) / D.teams.length), 'weekly video audits')}${kpi('Rinks flagged', flagged.length, `of ${D.teams.length}`)}</div>
  ${sec('Issues', storeNote())}<div class="card scroll">${issues.length ? `<table><thead><tr><th>Rink</th><th class="l">Problem</th><th class="l">Owner</th><th class="l">Status</th><th>Opened</th><th></th></tr></thead><tbody>${issues.map(([k, v]) => `<tr><td>${esc(T[v.team]?.name || v.team)}</td><td class="l">${esc(v.kind)}</td><td class="l"><select data-own="${esc(k)}" aria-label="Owner">${OWNERS.map(o => `<option ${v.owner === o ? 'selected' : ''}>${o}</option>`).join('')}</select></td><td class="l"><select data-st="${esc(k)}" aria-label="Status">${['Open', 'In progress', 'Fixed'].map(o => `<option ${v.status === o ? 'selected' : ''}>${o}</option>`).join('')}</select></td><td>${esc(v.created || '')}</td><td><button class="btn" data-idel="${esc(k)}">Delete</button></td></tr>`).join('')}</tbody></table>` : '<p class="muted" style="margin:0">No issues yet. Open one from a flagged rink below.</p>'}</div>
  ${sec('Flagged rinks', 'Rink bias = shots per game counted at this rink ÷ shots per game in this team\'s road games; 1.00 counts like everyone else.')}
  <div class="grid g2">${flagged.map(r => `<div class="card ent" style="--c:${DC[r.t.div]}"><div class="row sp"><h3>${tlink(r.t.id)}</h3><div class="chips">${flag(r).map(([a, c]) => `<span class="tag ${c}">${a}</span>`).join('')}</div></div>
  ${kvs([['Player shots', `${p0(r.x.homeShotsRec)} of ${r.x.homeN} home games`], ['On-ice players', p0(r.x.homeOnice)], ['Tracker accuracy', pc(r.t.trackerAcc)], ['Rink bias', f2(r.x.rinkBias)]])}
  <div class="acts"><button class="btn pri" data-open="${r.t.id}" data-kind="${esc(flag(r)[0][0])}">Open issue</button></div></div>`).join('')}</div>`;
};
after.quality = () => {
  document.querySelectorAll('[data-open]').forEach(b => b.onclick = async () => { await save('issues', b.dataset.open + '-' + Date.now(), { team: b.dataset.open, kind: b.dataset.kind, owner: b.dataset.kind.startsWith('Tracker') ? 'Tracker coordinator' : 'League statistician', status: 'Open', created: today() }); toast('Issue opened. ' + storeNote()); rerender(); });
  document.querySelectorAll('[data-own]').forEach(s => s.onchange = () => save('issues', s.dataset.own, { ...S.issues[s.dataset.own], owner: s.value }));
  document.querySelectorAll('[data-st]').forEach(s => s.onchange = () => { save('issues', s.dataset.st, { ...S.issues[s.dataset.st], status: s.value }); s.blur(); setTimeout(rerender, 50); });
  document.querySelectorAll('[data-idel]').forEach(b => b.onclick = () => remove('issues', b.dataset.idel).then(rerender));
};

// ============ MARKETING STUDIO ============
const TPL = { points: ['POINTS LEADER', p => p.pts, 'points', p => `${p.g} G · ${p.a} A`], goals: ['GOAL SCORER', p => p.g, 'goals', p => `${p.tr.s} shots`], hits: ['HIT LEADER', p => f1(p.r.h), 'hits per game', () => 'Tracked stat'], blocks: ['SHOT BLOCKER', p => f1(p.r.bk), 'blocks per game', () => 'Tracked stat'], faceoffs: ['FACEOFF KING', p => pc(p.r.fo), 'faceoffs won', p => `${p.tr.fw + p.tr.fl} draws`] };
function weekBox() { const [y, m, d] = D.meta.dataDate.split('-').map(Number); const d0 = new Date(y, m - 1, d - 6); const s0 = `${d0.getFullYear()}-${String(d0.getMonth() + 1).padStart(2, '0')}-${String(d0.getDate()).padStart(2, '0')}`; const gids = new Set(G.filter(g => g.date >= s0).map(g => g.id)); const w = {}; D.box.forEach(b => { if (gids.has(b[0])) { const x = w[b[1]] ||= { g: 0, a: 0, gp: 0 }; x.g += b[2]; x.a += b[3]; x.gp++; } }); return { w, n: gids.size, s0 }; }
function notes() {
  const top = D.players.slice().sort((a, b) => b.pts - a.pts || b.g - a.g), g1 = D.players.slice().sort((a, b) => b.g - a.g)[0], best = standings()[0], { w } = weekBox();
  const wk = Object.entries(w).sort((a, b) => (b[1].g + b[1].a) - (a[1].g + a[1].a))[0];
  const streak = D.teams.map(t => { let n = 0; for (const g of TT[t.id].games.slice().reverse()) { const h = g.home === t.id; if ((h ? g.hg : g.ag) > (h ? g.ag : g.hg)) n++; else break; } return { t, n }; }).sort((a, b) => b.n - a.n)[0];
  const gk = GKS.filter(g => g.gp >= 8).sort((a, b) => b.sv - a.sv)[0], fo = D.players.filter(p => p.r.fo != null && p.tr.fw + p.tr.fl >= 150).sort((a, b) => b.r.fo - a.r.fo)[0];
  return [`${top[0].name} (${T[top[0].team].name}) leads the league with ${top[0].pts} points in ${top[0].gp} games.`, g1.id !== top[0].id ? `${g1.name} (${T[g1.team].name}) leads in goals with ${g1.g}.` : '',
    wk ? `Player of the week: ${PL[wk[0]].name} (${T[PL[wk[0]].team].name}) had ${wk[1].g} goals and ${wk[1].a} assists in ${wk[1].gp} games.` : '', `${best.name} (${record(best)}) has the most points in the league, ${best.pts}.`,
    streak.n >= 3 ? `${streak.t.name} have won ${streak.n} straight.` : '', gk ? `${gk.name} (${T[gk.team].name}) leads goalies with 8+ games at a ${gk.sv.toFixed(3).replace(/^0/, '')} save percentage.` : '',
    fo ? `Tracked: ${fo.name} has won ${pc(fo.r.fo)} of his faceoffs, best in the league (150+ draws).` : ''].filter(Boolean);
}
VIEWS.studio = () => {
  const u = ui.studio, top = D.players.slice().sort((a, b) => b.pts - a.pts); if (!u.pid || !PL[u.pid]) u.pid = top[0].id;
  const { w, n, s0 } = weekBox(), wk = Object.entries(w).map(([k, v]) => ({ p: PL[k], ...v })).filter(x => x.p).sort((a, b) => (b.g + b.a) - (a.g + a.a) || b.g - a.g).slice(0, 5), sp = S.settings.sponsors || {};
  const cats = [['hits', 'Hits', 'Hit of the Week'], ['blocks', 'Blocked shots', 'Shot Blocker'], ['faceoffs', 'Faceoff %', 'Faceoff King'], ['points', 'Points', 'Top Scorer']];
  return title('Marketing studio', `This week's package: ${fmtDate(s0)}–${fmtDate(D.meta.dataDate)}, ${n} games. Every graphic carries its stat definition, data date and the synthetic label. Content is prepared here, not published live.`) +
  `<div class="grid g2" style="align-items:start"><div class="card"><h3>Player card</h3><div class="row" style="margin:12px 0"><select id="cpid" aria-label="Player" style="flex:1">${top.slice(0, 80).map(p => `<option value="${p.id}" ${u.pid === p.id ? 'selected' : ''}>${esc(p.name)} · ${esc(p.team)} · ${p.pts} pts</option>`).join('')}</select>
  <select id="ctpl" aria-label="Template">${Object.entries(TPL).map(([k, v]) => `<option value="${k}" ${u.tpl === k ? 'selected' : ''}>${v[0][0] + v[0].slice(1).toLowerCase()}</option>`).join('')}</select></div>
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
    cx.fillStyle = '#C9CED4'; cx.font = '500 48px "Plus Jakarta Sans", sans-serif'; cx.fillText(unit + ` in ${p.gp} games`, 84, 650);
    cx.fillStyle = '#FFFFFF'; cx.font = '700 104px "Barlow Condensed", sans-serif'; cx.fillText(p.name.toUpperCase(), 80, 920);
    cx.fillStyle = '#C9CED4'; cx.font = '500 42px "Plus Jakarta Sans", sans-serif'; cx.fillText(`#${p.no} · ${t.name} · ${sub(p)}`, 84, 1000);
    cx.fillStyle = '#8F969E'; cx.font = '400 28px "Plus Jakarta Sans", sans-serif'; cx.fillText(`Synthetic demo data · through ${D.meta.dataDate}`, 80, 1190);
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
  return title('Tracker app', 'One trained tracker per game on a tablet. Tap the player, then the event; every period is checked against the official shot total so gaps are fixed while they still can be.') +
  `<div class="card" style="margin-bottom:18px"><label class="small muted row" style="gap:8px">Game <select id="tgame" style="flex:1">${G.slice(-60).reverse().map(x => `<option value="${x.id}" ${x.id === u.gid ? 'selected' : ''}>${fmtDate(x.date)} · ${esc(T[x.away].name)} @ ${esc(T[x.home].name)}</option>`).join('')}</select></label></div>
  <div class="tracker"><div class="row sp" style="margin-bottom:16px"><div class="row"><button class="btn ${u.side === 'home' ? 'on' : ''}" data-side="home">${esc(T[g.home].city)} (home)</button><button class="btn ${u.side === 'away' ? 'on' : ''}" data-side="away">${esc(T[g.away].city)}</button></div>
  <div class="row">${[1, 2, 3].map(p => `<button class="btn ${u.per === p ? 'on' : ''}" data-per="${p}">Period ${p}</button>`).join('')}</div></div>
  <div class="row" style="align-items:flex-start;gap:20px"><div style="flex:1 1 320px"><div class="small" style="color:#AEB5BD;margin-bottom:8px">1 · Tap the player</div><div class="jgrid">${ro.map(p => `<button class="btn ${u.pid === p.id ? 'on' : ''}" data-pl="${p.id}" aria-label="#${p.no} ${esc(p.name)}"><b style="font:700 22px 'Barlow Condensed',sans-serif">${p.no}</b><span style="font-size:10px;color:#C9CED4">${p.role}</span></button>`).join('')}</div></div>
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
  ['Shot on goal', 'A shot that would have scored if the goalie had not stopped it; goals count', 'Tracked by player; the team total is official.'], ['Shot attempt', 'Shots on goal + missed shots + shots blocked by an opponent', 'Often called Corsi.'],
  ['Shot share', 'Team shots on goal ÷ (team + opponent shots on goal)', 'Above 50% means a team spends more time attacking.'], ['Shooting %', 'Goals ÷ shots on goal', 'Swings with luck; shot counts tell you whether scoring will hold up.'],
  ['Expected goals from shots', 'Shots × league shooting % for the position', 'Running hot: 3+ goals above it. Due to heat up: 3+ below.'], ['Faceoff %', 'Faceoffs won ÷ faceoffs taken', 'Shown after 50 draws.'],
  ['Blocked shot', 'Credited to the defender who stops an opponent\'s shot attempt', ''], ['Hit', 'Deliberate body contact that separates an opponent from the puck', 'The rulebook includes video examples.'],
  ['Takeaway / giveaway', 'Forced turnover won / own mistake that hands over the puck', 'Phase 2: varies more between scorekeepers.'], ['Rating (0–100)', 'Percentile of the average of three projection percentiles (scoring, games played, staying in the league), within position', 'Shown two ways: official stats only and with tracked stats. NHL-trained.'],
  ['R²', '1 − Σ(actual − predicted)² ÷ Σ(actual − average)²', 'Share of the differences between players a prediction gets right.'], ['Rink bias index', 'Events per game at a team\'s home rink ÷ events per game in its road games', '1.00 counts like everyone else.'],
  ['Tracking coverage', 'Games with complete tracking ÷ games played', 'Missing data stays missing, never zero.']];
VIEWS.metrics = () => title('Metric dictionary', 'What every number in the command center means and how it is calculated.') + `<div class="grid g2">${MET.map(([a, b, c]) => `<div class="card"><h3>${a}</h3><p style="margin:8px 0 4px;font-family:ui-monospace,monospace;font-size:13px">${b}</p>${c ? `<p class="small muted" style="margin:0">${c}</p>` : ''}</div>`).join('')}</div>`;

// ============ SETUP ============
const PHASES = [['proof', 'Proof and pitch', 'Data pipeline, tests and rating built; brief shared', 'League agrees to a pilot'], ['pilot', 'Division pilot', 'Tracker app in one division; tests rerun on NAHL data; first dashboards', 'Tracker accuracy and value of the stats proven'], ['league', 'League-wide', 'All 36 teams tracked; lineup engine; marketing layer; scout profiles', 'Rollout targets agreed with the league are met'], ['expand', 'Expand', 'On-ice and line data; then NA3HL and NAPHL', '—']];
VIEWS.setup = () => {
  const pl = S.settings.pilot || {}, gates = S.settings.gates || {}, div = pl.division || 'Central', tr = pl.trackers || {};
  const src = [['Synthetic demo league', 'Active', 't-blue', `${D.meta.games} games, ${D.players.length} skaters, ${D.teams.length} teams. Made up for this prototype.`], ['Official NAHL game data', 'Not connected', 't-org', 'Needs a licensed GameSheet feed through the league office. Real data drops into the same file layout.'],
    ['Tracked events (this app)', db ? 'Live' : 'This browser only', db ? 't-blue' : 't-org', 'Tracker entries, lineups, shortlists, issues, feedback and settings.'], ['NHL reference data', 'Loaded', 't-blue', 'Trains the rating and projection models until NAHL tracked data exists.'], ['NATV video', 'Not connected', 't-org', 'For audits and clips; access and rights to be agreed.']];
  return title('Setup and rollout', 'Where the data comes from, how the pilot is configured, and which gate each phase has to pass.') +
  `${sec('Data sources')}<div class="grid g3">${src.map(([a, b, c, d]) => `<div class="card ent" style="--c:${c === 't-blue' ? '#1D4E89' : '#D9661F'}"><div class="row sp"><h3>${a}</h3><span class="tag ${c}">${b}</span></div><p class="small muted" style="margin:0">${d}</p></div>`).join('')}</div>
  ${sec('Pilot settings', storeNote())}<div class="card"><div class="grid g2"><div><label class="row small" style="margin-bottom:12px;gap:8px">Pilot division <select id="spdiv">${DIVS.map(d => `<option ${d === div ? 'selected' : ''}>${d}</option>`).join('')}</select></label>
  <label class="row small" style="margin-bottom:12px;gap:8px"><input type="checkbox" id="spph2" ${pl.phase2 ? 'checked' : ''} style="width:18px;height:18px"> Turn on phase 2 events (takeaways, giveaways)</label>
  <label class="row small" style="gap:8px">Accuracy target <input type="number" id="spacc" min="80" max="100" value="${pl.target || 95}" style="width:90px"> %</label></div>
  <div><div class="small muted" style="margin-bottom:6px">Tracker for each home rink</div>${divTeams(div).map(t => `<label style="display:grid;grid-template-columns:150px minmax(0,1fr);gap:10px;align-items:center;margin:6px 0" class="small"><span>${esc(t.city)}</span><input type="text" data-trk="${t.id}" value="${esc(tr[t.id] || '')}" placeholder="Name or role"></label>`).join('')}</div></div>
  <div class="acts" style="margin-top:14px"><button class="btn pri" id="spsave">Save pilot settings</button></div></div>
  ${sec('Rollout phases and gates', 'Tick a gate when it has been passed.')}<div class="grid g2">${PHASES.map(([k, a, b, c], i) => `<div class="card ent" style="--c:${gates[k] ? '#17693A' : '#C3C9D0'}"><div class="row sp"><h3>${i + 1}. ${a}</h3><label class="small row" style="gap:6px"><input type="checkbox" data-gate="${k}" ${gates[k] ? 'checked' : ''} style="width:18px;height:18px">Gate passed</label></div>${kvs([['Ships', b], ['Gate', c]])}</div>`).join('')}</div>
  ${sec('Who sees what', 'Production adds sign-in per role and a privacy policy for player data; most players are minors.')}<div class="grid g4">${[['League office', 'Everything, all teams', 'Settings, issues, marketing'], ['Team staff', 'Their team in detail, league comparisons', 'Lineups, their tracker entries'], ['Scouts', 'Player profiles and ratings', 'Shortlists and notes'], ['Trackers', 'Tracker app for their games', 'Their game events']].map(([a, b, c]) => `<div class="card"><h3>${a}</h3>${kvs([['Sees', b], ['Changes', c]]).replace('130px', '70px')}</div>`).join('')}</div>`;
};
after.setup = () => {
  $('#spdiv').onchange = e => { S.settings.pilot = { ...(S.settings.pilot || {}), division: e.target.value }; rerender(); };
  $('#spsave').onclick = () => { const trackers = {}; document.querySelectorAll('[data-trk]').forEach(i => { if (i.value.trim()) trackers[i.dataset.trk] = i.value.trim().slice(0, 60); }); const pl = { division: $('#spdiv').value, phase2: $('#spph2').checked, target: +$('#spacc').value || 95, trackers: { ...(S.settings.pilot?.trackers || {}), ...trackers } }; S.settings.pilot = pl; save('settings', 'pilot', pl); toast('Pilot settings saved.'); };
  document.querySelectorAll('[data-gate]').forEach(c => c.onchange = () => { const gt = { ...(S.settings.gates || {}), [c.dataset.gate]: c.checked }; S.settings.gates = gt; save('settings', 'gates', gt); rerender(); });
};

// ============ PLAY DEMO (guided tour) ============
let tourAt = -1;
function tourSteps() {
  const hv = D.players.filter(p => p.pos === 'D' && p.delta != null).sort((a, b) => b.delta - a.delta)[0];
  return [['overview', 'Start of the week', 'The league office opens the command center: what needs attention, each division at a glance, and what changed since last time.'],
    ['team-hpi', 'A team command center', 'Every team gets its own page: form, how it compares with its division and the league, ratings for the whole roster, and what the stats are saying about individual players.'],
    ['scouting', 'Scouting: the players points undervalue', 'Tracked stats reveal players whose value never shows in the box score. Scouts add them to a shared shortlist with notes.'],
    [`player-${hv.id}`, 'One rating, built two ways', `${hv.name} rates ${rating(hv, 'nahl')} on official stats and ${rating(hv)} once blocks, hits and takeaways count. Each part of the rating is shown.`],
    ['lineup', 'Game day: from opponent to lineup', 'The coach marks who is out; the lineup rebuilds with a reason for every slot, plus an opponent report and a faceoff plan.'],
    ['quality', 'Data integrity', 'Gaps are flagged, left out of leaderboards (never counted as zero), and assigned to an owner until fixed.'],
    ['studio', 'Marketing: the weekly package', 'Player cards, player of the week, game notes and sponsor-branded tracked categories, each with its definition and data date.'],
    ['tracker', 'The tracker app', 'One tracker per game logs shots, faceoffs, blocks and hits, and checks every period against the official shot total.']];
}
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
$('#menu').onclick = () => $('#side').classList.toggle('open');
}
