# TODO: Connoisseurd 🎨

## ⚡ Next up
- [ ] **Deploy to GitHub Pages** `S`: nothing to build, just push and flip the Pages setting. One thing first: `index.html` carries a relative `og:image`, which no scraper resolves without an `og:url`. Rewrite the `og:` tags to absolute URLs or shared links unfurl blank, which for an app whose headline feature is a shareable card is the whole point missed.
- [ ] **The two landing modes are nearly the same deck** `S`: "The Canon" filters on `criticRating >= 8.5`, which matches 34 of 40 paintings, so "Masterpieces only" is 85% of Discover. Raise the cutoff, split on a different axis, or drop the mode. Do not just tune the number without checking what it leaves in.

## 📋 Backlog
- [ ] **Shareable permalink** `M`: encode a profile into a URL hash so a result can open in someone else's browser. Cheapest possible version of the Phase 2 social feature.
- [ ] **Make the axis-lean card more visual** `M`: still the most interesting output and among the plainest. Note the bars scale to the largest lean with a floor of 1 point, so the same bar length means different things for different users; the signed number beside it is load-bearing.
- [ ] **No zoom affordance on desktop** `S`: pinch-zoom is deliberately enabled and celebrated in a comment, but there is no mouse equivalent in an app about looking closely.
- [ ] **The rating screen is inaccessible by construction** `M`: the image `alt` is the same generic string for all forty, which is correct (a real description would spoil the blind rating) but leaves a screen-reader user with nothing to rate. Worth deciding explicitly rather than leaving implicit.

## 🔒 Decisions worth not reversing by accident
- `Comedian` (Cattelan, 2019) and the `Ecce Homo` restoration (2012) were dropped in v0.5: no free image exists on Commons and the app ships its images. `Black Square` and `Fountain` replaced them and serve the same "is this art?" provocation. Do not add them back without a licensed image.
- The A/B developer toggle for checkmark-slider submission, proposed in the old v0.3 plan, is deliberately not being built.
- **Sample thresholds are not decoration.** Every number in the thresholds block at the top of `app.js` has a reason recorded in [`memory/taste_profile_statistics.md`](memory/taste_profile_statistics.md). Lowering one to make the summary screen look fuller is the exact failure v0.7 existed to fix.
- **The community numbers are authored and the app says so.** Do not reword the about panel back into implying they are collected votes.

## Draft
Freeform scratch: half-formed ideas, questions to think about, things not yet worth a TODO line.

Completed items are archived in [`memory/completed.md`](memory/completed.md).
