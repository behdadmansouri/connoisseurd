# TODO archive

Detail removed from TODO.md during simplification passes, grouped by item title.
The current, short version of each item still lives in TODO.md; this is the
background that used to sit under it.

## 2026-08-27

### The two landing modes overlap heavily
"The Canon" filters on `criticRating >= 8.5`, which matches 34 of 40 paintings,
so "Masterpieces only" is 85% of Discover. Do not just tune the number without
checking what it leaves in.

### Phase 2: backend or stay static
Accounts and real votes change the app's character. The authored community
numbers are load-bearing and honestly labeled today; real votes mean
rebuilding the polarization model and losing the "well-read friend's estimate"
framing. Staying static-and-authored forever is a legitimate answer.

### Rating screen is inaccessible by construction
The image `alt` is the same generic string for all forty paintings, which is
correct (a real description would spoil the blind rating) but leaves a
screen-reader user with nothing to rate. Worth deciding explicitly rather than
leaving implicit.

### Next content batch: depth or breadth
18 of 26 movements are singletons that can never feed the movement card, and
34 of 40 critic ratings sit >= 8.5, which biases the Critic/Populist call.
Adding paintings that cluster existing movements and widen the critic range
would feed the profile engine; adding more famous singletons would not.

### Shareable permalink
Encode a profile into a URL hash so a result can open in someone else's
browser. Cheapest possible version of the Phase 2 social feature. The review
pass rates this the single highest-leverage item: the share card currently
carries no way back to the app.

### Make the axis-lean card more visual
Still the most interesting output and among the plainest. Note the bars scale
to the largest lean with a floor of 1 point, so the same bar length means
different things for different users; the signed number beside it is
load-bearing.

### Fix stale version strings and test counts
app.js and style.css headers still say v0.6; README says "96 checks", AGENTS.md
says "97", and both drift every time the suite grows.

### Codex compliance pair
Rename `memory/completed.md` to `changelog.md` (2026-08-18 convention), and
fold the `## 🔒 Decisions` section below into AGENTS.md's "Rules that are easy
to break by accident" (it duplicates it almost line for line; one fact, one
home), leaving a link in TODO.md.
