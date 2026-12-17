"""Turn data/raw.json (read from nahl.com) into data.json, the file the Command Center loads.

Ratings use the model in scripts/model.json: trained on NHL player-seasons, using only stats the
NAHL records today (goals, assists, power-play and shorthanded goals, penalty minutes, plus/minus).
"""
import json, math, re, datetime as dt
from collections import defaultdict
import numpy as np

RAW = json.load(open("data/raw.json"))
MODEL = json.load(open("scripts/model.json"))

# Short codes, city and nickname for each team (names as nahl.com writes them).
TEAMS = {
    "Aberdeen Wings": ("ABE", "Aberdeen", "Wings"), "Amarillo Wranglers": ("AMA", "Amarillo", "Wranglers"),
    "Anchorage Wolverines": ("ANC", "Anchorage", "Wolverines"), "Austin Bruins": ("AUS", "Austin", "Bruins"),
    "Billings Cattle Punchers": ("BIL", "Billings", "Cattle Punchers"), "Bismarck Bobcats": ("BIS", "Bismarck", "Bobcats"),
    "Corpus Christi IceRays": ("CCI", "Corpus Christi", "IceRays"), "Danbury Hat Tricks": ("DAN", "Danbury", "Hat Tricks"),
    "El Paso Rhinos": ("ELP", "El Paso", "Rhinos"), "Elmira Aviators": ("ELM", "Elmira", "Aviators"),
    "Fairbanks Ice Dogs": ("FAI", "Fairbanks", "Ice Dogs"), "Grand Junction River Hawks": ("GJR", "Grand Junction", "River Hawks"),
    "Houston Bulls": ("HOU", "Houston", "Bulls"), "Idaho Falls Spud Kings": ("IFS", "Idaho Falls", "Spud Kings"),
    "Janesville Jets": ("JAN", "Janesville", "Jets"), "Johnstown Tomahawks": ("JOH", "Johnstown", "Tomahawks"),
    "Kenai River Brown Bears": ("KEN", "Kenai River", "Brown Bears"), "Lone Star Brahmas": ("LSB", "Lone Star", "Brahmas"),
    "Maryland Black Bears": ("MDB", "Maryland", "Black Bears"), "Minnesota Mallards": ("MNM", "Minnesota", "Mallards"),
    "Minnesota Wilderness": ("MNW", "Minnesota", "Wilderness"), "Minot Minotauros": ("MOT", "Minot", "Minotauros"),
    "New Hampshire Mountain Kings": ("NHM", "New Hampshire", "Mountain Kings"), "New Jersey Titans": ("NJT", "New Jersey", "Titans"),
    "New Mexico Ice Wolves": ("NMI", "New Mexico", "Ice Wolves"), "Northeast Generals": ("NEG", "Northeast", "Generals"),
    "Odessa Jackalopes": ("ODE", "Odessa", "Jackalopes"), "Ogden Mustangs": ("OGD", "Ogden", "Mustangs"),
    "Oklahoma Warriors": ("OKW", "Oklahoma", "Warriors"), "Philadelphia Rebels": ("PHI", "Philadelphia", "Rebels"),
    "Pueblo Peppers": ("PUE", "Pueblo", "Peppers"), "Shreveport Mudbugs": ("SHR", "Shreveport", "Mudbugs"),
    "Springfield Jr. Blues": ("SPR", "Springfield", "Jr. Blues"), "St. Cloud Norsemen": ("STC", "St. Cloud", "Norsemen"),
    "Watertown Shamrocks": ("WAT", "Watertown", "Shamrocks"), "Wisconsin Windigo": ("WIS", "Wisconsin", "Windigo"),
}


DIVS = {"Central": ["Bismarck Bobcats", "Minot Minotauros", "Aberdeen Wings", "Watertown Shamrocks", "Austin Bruins", "St. Cloud Norsemen"],
    "East": ["Maryland Black Bears", "New Jersey Titans", "Northeast Generals", "Philadelphia Rebels", "Danbury Hat Tricks", "Elmira Aviators", "Johnstown Tomahawks", "New Hampshire Mountain Kings"],
    "Midwest": ["Anchorage Wolverines", "Minnesota Wilderness", "Janesville Jets", "Fairbanks Ice Dogs", "Minnesota Mallards", "Kenai River Brown Bears", "Wisconsin Windigo", "Springfield Jr. Blues"],
    "Mountain": ["Grand Junction River Hawks", "Ogden Mustangs", "Pueblo Peppers", "Billings Cattle Punchers", "Idaho Falls Spud Kings"],
    "South": ["Shreveport Mudbugs", "Lone Star Brahmas", "Odessa Jackalopes", "Corpus Christi IceRays", "New Mexico Ice Wolves", "Houston Bulls", "Oklahoma Warriors", "El Paso Rhinos", "Amarillo Wranglers"]}
DIV_OF = {n: d for d, ns in DIVS.items() for n in ns}
TOL = 3   # a side's player shots count as recorded when they add up to the team total within this many


def num(x, d=0):
    try: return int(str(x).replace(",", "").strip())
    except Exception:
        try: return float(str(x).replace(",", "").replace("%", "").strip())
        except Exception: return d


def title(name):
    s = " ".join(w.capitalize() for w in re.sub(r"\s*-\s*", "-", str(name).replace("\n", " ")).split())
    s = re.sub(r"\b(Mc|Mac)([a-z])", lambda m: m.group(1) + m.group(2).upper(), s)
    s = re.sub(r"(['\-])([a-z])", lambda m: m.group(1) + m.group(2).upper(), s)
    return s


def key(name): return re.sub(r"[^a-z]", "", str(name).lower())


def iso(d):
    m = re.match(r"([A-Z][a-z]{2}) (\d{1,2}), (\d{4})", d or "")
    return dt.datetime.strptime(" ".join(m.groups()), "%b %d %Y").date().isoformat() if m else None


# ---------- teams ----------
teams, by_tid, by_logo = [], {}, {}
for t in RAW["teams"]:
    code, city, nick = TEAMS.get(t["name"], (re.sub(r"[^A-Z]", "", t["name"].upper())[:3], t["name"], ""))
    T = dict(id=code, city=city, nick=nick, name=t["name"], div=DIV_OF.get(t["name"]) or re.sub(r" Division$", "", t["div"] or ""), tid=t["team_id"], gp=num(t["GP"]), w=num(t["W"]), l=num(t["L"]),
             otl=num(t["OTL"]) + num(t["SOL"]), pts=num(t["PTS"]), gf=num(t["GF"]), ga=num(t["GA"]), pim=num(t["PIM"]), streak=t.get("STK") or "")
    teams.append(T); by_tid[t["team_id"]] = T
    if t.get("logo"): by_logo[t["logo"]] = T

# ---------- rosters ----------
bio, num_map = {}, defaultdict(dict)   # player_id -> bio ; team code -> {jersey: player_id}
for r in RAW["rosters"]:
    T = by_tid.get(r["team_id"])
    if not T or not r.get("player_id"): continue
    pid = r["player_id"]
    b = dict(pid=pid, name=title(r["name"]), no=num(r["no"], None), pos="G" if r["group"] == "Goalies" else ("D" if r["group"] == "Defensemen" else "F"),
             team=T["id"], dob=r.get("dob") or "", ht=r.get("height") or "", wt=num(r.get("weight"), None), home=r.get("hometown") or "", hand=r.get("hand") or "",
             cap=r.get("mark") or "")
    bio[pid] = b
    if b["no"] is not None: num_map[T["id"]][b["no"]] = pid

name_map = defaultdict(set)   # normalized name -> player ids (rosters and season stats)
for pid, b in bio.items(): name_map[key(b["name"])].add(pid)
for r in RAW["skaters"]["rows"]:
    if r.get("player_id"): name_map[key(r["cells"].get("Name", ""))].add(r["player_id"])

# ---------- schedule and box scores ----------
boxes = {b["game_id"]: b for b in RAW["boxes"]}
games, box_rows, data_date, side_rec = [], [], None, {}
for g in RAW["schedule"]:
    b = boxes.get(g["game_id"])
    H, A = by_tid.get(g["home_id"]), by_tid.get(g["away_id"])
    if not b or not H or not A or not b.get("scoring") or not b.get("sog"): continue
    sc, so = b["scoring"], b["sog"]
    try:
        tot = sc["head"].index("TOTAL")
        ag, hg = num(sc["rows"][0][tot]), num(sc["rows"][1][tot])
        st = so["head"].index("TOTAL"); as_, hs = num(so["rows"][0][st]), num(so["rows"][1][st])
    except Exception:
        continue
    heads = [h.upper() for h in sc["head"]]
    ot = any(h.startswith("OT") or h == "SO" for h in heads) and any(num(sc["rows"][i][j]) > 0 or "SO" in heads for i in range(2) for j, h in enumerate(heads) if h.startswith("OT") or h == "SO")
    shootout = "SO" in heads or "SO" in (b.get("status") or "").upper()
    if "OT" in (b.get("status") or "").upper() or shootout: ot = True
    date = iso(g["date"]); data_date = max(data_date or date, date)
    sides = [A, H]
    skt = b.get("skaters", [])[:2]
    # tables are normally visitor then home; check with jersey numbers and swap if the other order fits better
    def fit(tab, T): return sum(1 for r in tab["rows"] if r and num(r[0], None) in num_map[T["id"]])
    if len(skt) == 2 and fit(skt[0], H) + fit(skt[1], A) > fit(skt[0], A) + fit(skt[1], H): skt = [skt[1], skt[0]]
    rec_shots, rec_pm = [], []
    for side, tab in zip(sides, skt):
        hd = tab["head"]; ix = {k: hd.index(k) for k in ("#", "Skater", "Pos", "G", "A", "PIM", "Shots", "+/-") if k in hd}
        tot_s, any_pm, side_rows = 0, False, []
        for r in tab["rows"]:
            if len(r) < len(hd): continue
            jn = num(r[ix["#"]], None); pid = num_map[side["id"]].get(jn)
            nm = key(r[ix["Skater"]])
            if pid is not None and key(bio[pid]["name"]) != nm and len(name_map.get(nm, ())) == 1: pid = next(iter(name_map[nm]))
            if pid is None and len(name_map.get(nm, ())) == 1: pid = next(iter(name_map[nm]))
            s = num(r[ix["Shots"]]) if "Shots" in ix else 0; pm = num(r[ix["+/-"]]) if "+/-" in ix else 0
            tot_s += s; any_pm = any_pm or pm != 0
            if pid is not None:
                side_rows.append(pid)
                box_rows.append([g["game_id"], pid, num(r[ix["G"]]), num(r[ix["A"]]), s, None, None, None, None, None, None, None, None, num(r[ix["PIM"]]), pm])
        ok = tot_s > 0 and abs(tot_s - (as_ if side is A else hs)) <= TOL
        rec_shots.append(ok); rec_pm.append(any_pm)
        for pid in side_rows: side_rec[(g["game_id"], pid)] = ok
    games.append(dict(id=g["game_id"], date=date, home=H["id"], away=A["id"], hg=hg, ag=ag, hs=hs, as_=as_, ot=bool(ot and hg != ag), so=bool(shootout),
                      shotsRec=bool(len(rec_shots) == 2 and all(rec_shots)), oniceRec=bool(len(rec_pm) == 2 and all(rec_pm)), att=num(g.get("att")),
                      shotsRecHome=bool(rec_shots[1]) if len(rec_shots) == 2 else False, shotsRecAway=bool(rec_shots[0]) if len(rec_shots) == 2 else False))
games.sort(key=lambda x: (x["date"], x["id"]))

# team shots and data coverage from the box scores
for T in teams:
    tg = [x for x in games if T["id"] in (x["home"], x["away"])]; hg_ = [x for x in tg if x["home"] == T["id"]]
    T["sf"] = sum(x["hs"] if x["home"] == T["id"] else x["as_"] for x in tg); T["sa"] = sum(x["as_"] if x["home"] == T["id"] else x["hs"] for x in tg)
    T["shotsRec"] = round(sum(x["shotsRec"] for x in hg_) / len(hg_), 3) if hg_ else None
    T["oniceRec"] = round(sum(x["oniceRec"] for x in hg_) / len(hg_), 3) if hg_ else None
    T["boxGp"] = len(tg)

# ---------- skaters ----------
def col(c, *names):
    for n in names:
        if n in c: return c[n]
    return None

season = {}
for r in RAW["skaters"]["rows"]:
    c, pid = r["cells"], r.get("player_id")
    if not pid: continue
    x = season.setdefault(pid, defaultdict(int))
    for k, names in dict(gp=("GP",), g=("G",), a=("A",), ppg=("PPG",), ppa=("PPA",), shg=("SHG",), sha=("SHA",), gwg=("GWG",), pim=("PIM",), pm=("+/-",), s=("SH", "S", "Shots")).items():
        x[k] += num(col(c, *names))
    x["name"] = col(c, "Name") or ""; x["pos"] = col(c, "Pos") or ""
    lg = [by_logo[l]["id"] for l in r.get("logos", []) if l in by_logo]
    if lg: x["team"] = lg[-1]
    x["no"] = num(col(c, "#"), None)

# per-game box totals (for shots coverage and game logs)
bt = defaultdict(lambda: dict(gp=0, s=0, sgp=0, g=0, pmgp=0, pm=0))
gmeta = {x["id"]: x for x in games}
for b in box_rows:
    gm = gmeta[b[0]]; z = bt[b[1]]; z["gp"] += 1
    if side_rec.get((b[0], b[1])): z["s"] += b[4]; z["sgp"] += 1; z["g"] += b[2]
    if gm["oniceRec"]: z["pm"] += b[14]; z["pmgp"] += 1

players = []
for pid, x in season.items():
    b = bio.get(pid, {})
    pos = b.get("pos") or ("D" if x["pos"].upper().startswith("D") else "F")
    if pos == "G": continue
    team = b.get("team") or x.get("team")
    if not team: continue
    gp = x["gp"]
    age = None
    if b.get("dob"):
        try:
            d0 = dt.date.fromisoformat(b["dob"]); dd = dt.date.fromisoformat(data_date)
            age = dd.year - d0.year - ((dd.month, dd.day) < (d0.month, d0.day))
        except Exception: pass
    z = bt.get(pid, {})
    players.append(dict(id=pid, name=b.get("name") or title(x["name"]), no=b.get("no") if b.get("no") is not None else x.get("no"), pos=pos, role=pos, team=team,
        age=age, dob=b.get("dob", ""), ht=b.get("ht", ""), wt=b.get("wt"), home=b.get("home", ""), hand=b.get("hand", ""), commit="",
        gp=gp, g=x["g"], a=x["a"], pts=x["g"] + x["a"], ppg=x["ppg"], ppa=x["ppa"], shg=x["shg"], sha=x["sha"], gwg=x["gwg"], pim=x["pim"], pm=x["pm"],
        pmGp=gp, sOff=z.get("s", 0), sOffGp=z.get("sgp", 0), gOff=z.get("g", 0),
        tr=dict(s=x["s"], ms=None, ab=None, bk=None, h=None, tk=None, gv=None, fw=None, fl=None), line=None))

# merge duplicate entries of the same player on the same team (the stats page can list him twice)
merged = {}
for p in players:
    k = (key(p["name"]), p["team"])
    if k in merged:
        q = merged[k]
        for f in ("gp", "g", "a", "pts", "ppg", "ppa", "shg", "sha", "gwg", "pim", "pm", "pmGp", "sOff", "sOffGp", "gOff"): q[f] += p[f]
        q["tr"]["s"] += p["tr"]["s"]
        for b in box_rows:
            if b[1] == p["id"]: b[1] = q["id"]
        for f in ("age", "dob", "ht", "wt", "home", "hand", "no"):
            if q.get(f) in (None, "") and p.get(f) not in (None, ""): q[f] = p[f]
    else: merged[k] = p
players = list(merged.values())

# ---------- ratings (today's stats, NHL-trained) ----------
el = [p for p in players if p["gp"] >= 8]
F = {k: np.array([p[k] / p["gp"] for p in el], float) for k in ("g", "a", "ppg", "shg", "pim", "pm")}
Dm = np.array([1 if p["pos"] == "D" else 0 for p in el])
feat = np.column_stack([F["g"], F["a"], F["ppg"], F["shg"], F["pim"], F["pm"]])
Zs = feat.copy()
for d in (0, 1):
    m = Dm == d
    Zs[m] = (feat[m] - feat[m].mean(0)) / (feat[m].std(0, ddof=1) + 1e-9)
gpmax = max(p["gp"] for p in el)
X = np.column_stack([Zs, np.array([p["gp"] / gpmax for p in el]), Dm])
lin = lambda m: X @ np.array(m["coef"]) + m["b"]
zp = lin(MODEL["pts"]); gpr = np.clip(lin(MODEL["gp"]), .05, 1) * 60; stay = 1 / (1 + np.exp(-lin(MODEL["stay"])))
pts_now = np.array([p["pts"] / p["gp"] for p in el])
proj = zp.copy()
for d in (0, 1):
    m = Dm == d; proj[m] = zp[m] * pts_now[m].std(ddof=1) + pts_now[m].mean()

def pct(v):
    out = np.zeros(len(v))
    for d in (0, 1):
        m = np.where(Dm == d)[0]; r = v[m].argsort().argsort()
        # average rank for ties, as a percentile 0-100
        vals = v[m]; order = {}
        for i, val in enumerate(vals): order.setdefault(val, []).append(r[i])
        out[m] = [(np.mean(order[val]) + 1) / len(m) * 100 for val in vals]
    return out

pp, pg, ps = pct(proj), pct(gpr), pct(stay)
comp = (pp + pg + ps) / 3
# Current rating: how good he is now against every player at his position (for coaches and line building).
rating = np.clip(np.round(pct(comp), 1), 0.1, 100)
# Prospect rating: the same score compared with what players his age usually score (for scouts).
# Older players score higher simply because they're older, so each position gets a straight-line fit of score on age
# and the prospect rating ranks how far above or below that line a player is. Unknown ages get no adjustment.
ages = np.array([p["age"] if p["age"] is not None else np.nan for p in el], float)
def zpos(v):   # z-score within position, so the scale has no ceiling
    out = np.zeros(len(v))
    for d in (0, 1):
        m = Dm == d; out[m] = (v[m] - v[m].mean()) / (v[m].std() + 1e-9)
    return out
zcomp = (zpos(proj) + zpos(gpr) + zpos(np.log(stay / (1 - stay + 1e-9)))) / 3
adj = zcomp.copy(); age_fit = {}
for d in (0, 1):
    m = (Dm == d) & ~np.isnan(ages)
    b, a = np.polyfit(ages[m], zcomp[m], 1)
    age_fit["D" if d else "F"] = dict(per_year_sd=round(float(b), 3), n=int(m.sum()))
    mm = Dm == d
    exp_ = np.where(np.isnan(ages[mm]), zcomp[mm].mean(), a + b * ages[mm])
    adj[mm] = zcomp[mm] - exp_
adj = np.where(np.isnan(ages), -1e9, adj)
prospect = np.clip(np.round(pct(adj), 1), 0.1, 100)
# re-rank among players with a known age only
for d in (0, 1):
    m = (Dm == d) & ~np.isnan(ages); r_ = adj[m].argsort().argsort()
    prospect[m] = np.clip(np.round((r_ + 1) / m.sum() * 100, 1), 0.1, 100)
print("age effect on the score (standard deviations per year of age):", age_fit)
for i, p in enumerate(el):
    p["nahl"] = dict(rating=float(rating[i]), prospect=None if np.isnan(ages[i]) else float(prospect[i]), proj=round(float(proj[i]), 2), gp=round(float(gpr[i]), 1), stay=round(float(stay[i]), 3),
                     pPts=int(round(pp[i])), pGp=int(round(pg[i])), pStay=int(round(ps[i])))

# ---------- goalies ----------
goalies = []
for r in RAW["goalies"]["rows"]:
    c, pid = r["cells"], r.get("player_id")
    if not pid: continue
    b = bio.get(pid, {}); lg = [by_logo[l]["id"] for l in r.get("logos", []) if l in by_logo]
    team = b.get("team") or (lg[-1] if lg else None)
    if not team: continue
    gp = num(col(c, "GP")); ga = num(col(c, "GA")); sa = num(col(c, "SA", "Shots")); sv = col(c, "SV%", "SVPCT")
    svv = num(sv, None); svv = svv / 100 if svv and svv > 1 else svv
    goalies.append(dict(id=pid, name=b.get("name") or title(col(c, "Name") or ""), no=b.get("no"), team=team, gp=gp, sa=sa, ga=ga,
                        sv=round(svv, 3) if svv else (round(1 - ga / sa, 3) if sa else None), gaa=num(col(c, "GAA"), None), w=num(col(c, "W")), so=num(col(c, "SO"))))

out = dict(meta=dict(synthetic=False, league="NAHL", season="2026-27", dataDate=data_date, games=len(games), source="nahl.com public stats pages",
                     scrapedAt=RAW.get("scraped_at"), model=MODEL["trained_on"] + ", today's NAHL stats only", ageFit=age_fit),
           teams=teams, players=players, goalies=goalies, games=games, box=box_rows)
json.dump(out, open("data/nahl.json", "w"), separators=(",", ":"))
print("data/nahl.json:", len(teams), "teams,", len(players), "skaters,", len(el), "rated,", len(goalies), "goalies,", len(games), "games,", len(box_rows), "box rows, through", data_date)
