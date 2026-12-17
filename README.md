# NAHL Command Center (prototype)

A working prototype of the NAHL Command Center. It has two purposes:

- **For teams:** season and game-day decisions. A line optimizer builds the four lines and three pairs that get the most from the roster and shows which players move; game day reads the opponent, sets the focus and builds the lineup; each team gets a weekly decisions page.
- **For scouts:** evaluating NAHL players for the next level. A prospect board filtered by position, age and commitment, a 0–100 rating built two ways, hidden-value players, side-by-side comparison and a shortlist with notes.

Both run on more stats than the NAHL records today. The site shows which stats are recorded every game, which only at some rinks, and which we're proposing to add (marked ADDED): blocked shots, hits, faceoffs, missed and blocked shot attempts, shots by player at every rink, then takeaways and giveaways.

**Data:** real NAHL stats, read every morning from the public pages on nahl.com by the GitHub job in `.github/workflows/nahl-data.yml` (`scripts/scrape.py` reads the pages, `scripts/build.py` builds `data/nahl.json` and the ratings). The pages under **Tracking demo** (Stats we're adding, Hidden value, Lines with added stats, Tracker app) use a made-up demo league in `demo.json`, because the added stats (blocks, hits, faceoffs, takeaways) aren't recorded by the NAHL yet.

## Using it

- **Play demo** (top right) walks through the main features in eight steps.
- **Feedback** saves a comment on the page you are looking at. On this website, feedback, shortlists, lineups and issues are saved in your own browser; use *Download all feedback* to send comments in.

## Files

| File | What it is |
|---|---|
| `index.html` | Page layout and styles |
| `app.js` | All pages and logic |
| `data/nahl.json` | Real NAHL data the site loads (teams, skaters with ratings, goalies, games, box scores) |
| `data/raw.json` | What the daily job read from nahl.com |
| `demo.json` | The made-up demo league for the tracking demo pages |

Ratings use `scripts/model.json`, a model trained on NHL player-seasons using only the stats the NAHL records today.

## Running locally

Any static server works, for example `python3 -m http.server` in this folder, then open http://localhost:8000.
