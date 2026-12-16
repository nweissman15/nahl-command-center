# NAHL Command Center (prototype)

A working prototype of the NAHL Marketing Command Center: league overview, divisions, team and player pages, ratings built two ways (official stats only, and with tracked stats), scouting shortlist, lineup and matchup builder, data-quality issues, marketing studio and a tablet tracker app.

**All data is synthetic.** The league, teams, players and stats are made up for this demo and are illustrative only.

## Using it

- **Play demo** (top right) walks through the main features in eight steps.
- **Feedback** saves a comment on the page you are looking at. On this website, feedback, shortlists, lineups and issues are saved in your own browser; use *Download all feedback* to send comments in.

## Files

| File | What it is |
|---|---|
| `index.html` | Page layout and styles |
| `app.js` | All pages and logic |
| `data.json` | The synthetic league (36 teams, 460 games, player box scores, ratings) |

Real NAHL data can replace `data.json` later using the same layout; nothing else needs to change.

## Running locally

Any static server works, for example `python3 -m http.server` in this folder, then open http://localhost:8000.
