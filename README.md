# NAHL Command Center (prototype)

A working prototype of the NAHL Command Center. It has two purposes:

- **For teams:** season and game-day decisions. A line optimizer builds the four lines and three pairs that get the most from the roster and shows which players move; game day reads the opponent, sets the focus and builds the lineup; each team gets a weekly decisions page.
- **For scouts:** evaluating NAHL players for the next level. A prospect board filtered by position, age and commitment, a 0–100 rating built two ways, hidden-value players, side-by-side comparison and a shortlist with notes.

Both run on more stats than the NAHL records today. The site shows which stats are recorded every game, which only at some rinks, and which we're proposing to add (marked ADDED): blocked shots, hits, faceoffs, missed and blocked shot attempts, shots by player at every rink, then takeaways and giveaways.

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
