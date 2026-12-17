"""Read the NAHL's public stats pages (nahl.com) and save the raw data to data/raw.json.

Runs in GitHub Actions with a headless browser, because the pages are built by JavaScript.
Collects: standings and divisions, team rosters (number, position, birth date, height, weight,
hometown), season skater and goalie stats, the full schedule, and a box score for every finished game.
Coaches and officials are not collected.
"""
import asyncio, json, os, re, sys, time
from playwright.async_api import async_playwright

SITE = "https://nahl.com"
SEASON = int(os.environ.get("NAHL_SEASON", "15192"))   # 2026-27 regular season
LEAGUE = 4
OUT = os.environ.get("OUT", "data/raw.json")
WORKERS = int(os.environ.get("WORKERS", "4"))

TABLES_JS = """() => [...document.querySelectorAll('table')].map(t => ({
  rows: [...t.rows].map(r => ({
    cells: [...r.cells].map(c => c.innerText.trim().replace(/\\s+/g, ' ')),
    links: [...r.querySelectorAll('a')].map(a => a.getAttribute('href') || ''),
    imgs: [...r.querySelectorAll('img')].map(i => (i.getAttribute('src') || '').split('/').slice(-2, -1)[0] || '')
  }))
}))"""


async def tables(page, min_rows=3, timeout=30000):
    t0 = time.time()
    while True:
        ts = await page.evaluate(TABLES_JS)
        if any(len(t["rows"]) >= min_rows for t in ts) or time.time() - t0 > timeout / 1000:
            return ts
        await page.wait_for_timeout(500)


async def goto(page, url, tries=3):
    for i in range(tries):
        try:
            await page.goto(url, wait_until="domcontentloaded", timeout=60000)
            return
        except Exception as e:
            if i == tries - 1: raise
            await page.wait_for_timeout(3000)


def qid(href, key):
    m = re.search(key + r"=(\d+)", href or "")
    return int(m.group(1)) if m else None


async def standings(page):
    await goto(page, f"{SITE}/standings/?league_id={LEAGUE}&season_id={SEASON}&type=division&mode=overall")
    await page.wait_for_selector("table tr td", timeout=60000)
    await page.wait_for_timeout(2500)
    info = await page.evaluate("""() => [...document.querySelectorAll('table')].filter(t => t.rows.length > 3).map(t => {
      let title = '', el = t;
      for (let i = 0; i < 8 && !title; i++) { el = el.parentElement; if (!el) break;
        const h = [...el.querySelectorAll('h1,h2,h3,h4,h5,h6,[class*=title],[class*=Title],[class*=header]')].find(x => !x.contains(t) && x.innerText.trim());
        if (h) title = h.innerText.trim(); }
      return { title, head: [...t.rows[0].cells].map(c => c.innerText.trim()),
        rows: [...t.rows].slice(1).map(r => ({ cells: [...r.cells].map(c => c.innerText.trim()), link: r.querySelector('a')?.getAttribute('href') || '',
          logo: ((r.querySelector('img')?.getAttribute('src') || '').split('/').slice(-2, -1)[0]) || '' })) };
    })""")
    teams = []
    for t in info:
        div = t["title"].replace(" Division", "").strip()
        head = t["head"]
        for r in t["rows"]:
            c = dict(zip(head, r["cells"]))
            teams.append(dict(team_id=qid(r["link"], "team_id"), name=c.get("Team Name", ""), div=div, logo=r["logo"],
                              **{k: c.get(k) for k in ("GP", "W", "L", "OTL", "SOL", "PTS", "GF", "GA", "PIM", "STK", "P10")}))
    return teams


async def roster(page, team):
    await goto(page, f"{SITE}/team-details?team_id={team['team_id']}&season_id={SEASON}")
    await page.get_by_role("tab", name=re.compile("roster", re.I)).click(timeout=60000)
    await page.wait_for_timeout(1500)
    ts = await tables(page, 3)
    out = []
    for t in ts:
        if not t["rows"]: continue
        grp = t["rows"][0]["cells"][0] if t["rows"][0]["cells"] else ""
        if grp not in ("Forwards", "Defensemen", "Goalies"): continue
        head = t["rows"][1]["cells"]
        for r in t["rows"][2:]:
            c = r["cells"]
            if len(c) < 6: continue
            out.append(dict(team_id=team["team_id"], group=grp, no=c[0], name=c[1], mark=c[2], pos=c[3], hand=c[4], dob=c[5],
                            height=c[6] if len(c) > 6 else "", weight=c[7] if len(c) > 7 else "", hometown=c[8] if len(c) > 8 else "",
                            player_id=next((qid(h, "player_id") for h in r["links"] if "player_id" in h), None)))
    return out


async def stat_table(page, path):
    await goto(page, f"{SITE}/{path}/?league_id={LEAGUE}&season_id={SEASON}&stat_class=&team_id=all-teams")
    await page.wait_for_selector("table tr td", timeout=60000)
    await page.wait_for_timeout(3000)
    ts = await tables(page, 20)
    t = max(ts, key=lambda t: len(t["rows"]))
    head = t["rows"][0]["cells"]
    rows = []
    for r in t["rows"][1:]:
        rows.append(dict(cells=dict(zip(head, r["cells"])), raw=r["cells"], player_id=next((qid(h, "player_id") for h in r["links"] if "player_id" in h), None),
                         logos=r["imgs"]))
    return dict(head=head, rows=rows)


async def schedule(page):
    await goto(page, f"{SITE}/schedule/?month=all-months&team_id=all-teams&league_id={LEAGUE}&season_id={SEASON}")
    await page.wait_for_selector("table tr td", timeout=60000)
    await page.wait_for_timeout(4000)
    ts = await tables(page, 20)
    games = []
    for t in ts:
        if not t["rows"] or t["rows"][0]["cells"][:3] != ["Date", "Visitor", "Score"]: continue
        for r in t["rows"][1:]:
            c = r["cells"]
            gid = next((qid(h, "game_id") for h in r["links"] if "game_id" in h), None)
            tids = [qid(h, "team_id") for h in r["links"] if "team_id" in h]
            if not gid or len(tids) < 2: continue
            games.append(dict(game_id=gid, date=c[0], away_id=tids[0], home_id=tids[1], score=c[2], location=c[4] if len(c) > 4 else "", att=c[5] if len(c) > 5 else ""))
    return games


async def game_center(page, g):
    await goto(page, f"{SITE}/game-center?game_id={g['game_id']}&season_id={SEASON}")
    await page.wait_for_selector("table tr td", timeout=60000)
    # the box score loads in pieces: wait until the shots table and real goalie rows are there
    try:
        await page.wait_for_function("""() => { const ts = [...document.querySelectorAll('table')];
          const sog = ts.some(t => t.rows[0] && t.rows[0].cells[0] && t.rows[0].cells[0].innerText.trim() === 'SOG' && t.rows.length >= 3);
          const gk = ts.filter(t => t.rows[0] && t.rows[0].cells[1] && t.rows[0].cells[1].innerText.trim() === 'Goalie');
          return sog && gk.length >= 2 && gk.every(t => t.rows[1] && /^\\d/.test(t.rows[1].cells[0].innerText.trim())); }""", timeout=45000)
    except Exception:
        pass
    await page.wait_for_timeout(500)
    ts = await tables(page, 3)
    status = await page.evaluate("() => { const m = document.body.innerText.match(/\\b(Final(?:\\s*[-/]?\\s*(?:OT|SO|\\d?OT))?)\\b/i); return m ? m[1] : ''; }")
    out = dict(game_id=g["game_id"], status=status, scoring=None, sog=None, skaters=[], goalies=[])
    for t in ts:
        if not t["rows"]: continue
        h = t["rows"][0]["cells"]
        if h and h[0] == "Scoring" and out["scoring"] is None: out["scoring"] = dict(head=h, rows=[r["cells"] for r in t["rows"][1:]])
        elif h and h[0] == "SOG" and out["sog"] is None: out["sog"] = dict(head=h, rows=[r["cells"] for r in t["rows"][1:]])
        elif h[:3] == ["#", "Skater", "Pos"]: out["skaters"].append(dict(head=h, rows=[r["cells"] for r in t["rows"][1:]], links=[r["links"] for r in t["rows"][1:]]))
        elif h[:3] == ["#", "Goalie", "GA"]: out["goalies"].append(dict(head=h, rows=[r["cells"] for r in t["rows"][1:]]))
    return out


async def run_pool(browser, items, fn, label):
    q = asyncio.Queue()
    for it in items: q.put_nowait(it)
    results, errors = [], []
    async def worker():
        page = await browser.new_page()
        while not q.empty():
            it = await q.get()
            for attempt in range(3):
                try:
                    results.append(await fn(page, it)); break
                except Exception as e:
                    if attempt == 2: errors.append((it, str(e)[:200]))
                    else:
                        await page.close(); page = await browser.new_page()
            if len(results) % 25 == 0: print(f"  {label}: {len(results)}/{len(items)}", flush=True)
        await page.close()
    await asyncio.gather(*[worker() for _ in range(WORKERS)])
    print(f"{label}: {len(results)} ok, {len(errors)} failed", flush=True)
    for e in errors[:10]: print("   failed:", e, flush=True)
    return results, errors


async def main():
    prev = {}
    if os.path.exists(OUT):
        try: prev = json.load(open(OUT))
        except Exception: prev = {}
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        page = await browser.new_page()
        teams = await standings(page); print("teams", len(teams), flush=True)
        skaters = await stat_table(page, "skater-stats"); print("skater rows", len(skaters["rows"]), flush=True)
        goalies = await stat_table(page, "goalie-stats"); print("goalie rows", len(goalies["rows"]), flush=True)
        games = await schedule(page); print("schedule", len(games), flush=True)
        await page.close()
        rost, _ = await run_pool(browser, teams, roster, "rosters")
        played = [g for g in games if re.match(r"^\d+\s*-\s*\d+", g["score"] or "") and g["score"].replace(" ", "") != "0-0"]
        have = {b["game_id"]: b for b in prev.get("boxes", []) if b.get("status") and b.get("sog")}
        todo = [g for g in played if g["game_id"] not in have]
        print("games played", len(played), "new to fetch", len(todo), flush=True)
        boxes, _ = await run_pool(browser, todo, game_center, "box scores")
        await browser.close()
    allbox = list(have.values()) + boxes
    data = dict(season_id=SEASON, scraped_at=time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), source=SITE,
                teams=teams, rosters=[r for rr in rost for r in rr], skaters=skaters, goalies=goalies, schedule=games, boxes=allbox)
    os.makedirs(os.path.dirname(OUT) or ".", exist_ok=True)
    json.dump(data, open(OUT, "w"))
    print("saved", OUT, "teams", len(teams), "roster rows", len(data["rosters"]), "boxes", len(allbox), flush=True)
    if len(teams) < 30 or len(allbox) < 0.9 * len(played):
        print("WARNING: incomplete scrape", flush=True)


if __name__ == "__main__":
    asyncio.run(main())
