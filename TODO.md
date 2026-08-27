# TODO: Connoisseurd 🎨

## ⚡ Next up
- [ ] 🧍 **The two landing modes overlap heavily** `S` - "The Canon" and "Masterpieces only" show nearly the same paintings; raise the cutoff, split differently, or drop one.
- [ ] 🤖 **`buildDeck` hardcodes 8.5 instead of `CANON_CUTOFF`** `S` - Use the constant so the cutoff above can be tuned in one place. `app.js` ~line 512.

## 🤔 Needs your call
- [ ] 🧍 **Phase 2: backend or stay static** `L` `think` - Add accounts and real votes, or keep the authored numbers as-is; both are legitimate. Details: [docs/review-2026-08.md](docs/review-2026-08.md).
- [ ] 🧍 **Rating screen is inaccessible by construction** `M` - Screen-reader users can't rate: `alt` text is generic on purpose, to avoid spoiling the blind rating.
- [ ] 🧍 **Next content batch: depth or breadth** `M` `think` - New paintings could cluster movements and widen the critic range (feeds the profile), or add famous singletons (doesn't).

## 📋 Backlog
- [ ] 🤖 **Shareable permalink** `M` - Encode a result into a URL hash so it's shareable. Highest-leverage item per [docs/review-2026-08.md](docs/review-2026-08.md).
- [ ] 🤖 **Make the axis-lean card more visual** `M` - Most interesting output, plainest looking; keep the signed number, bar length alone is misleading.
- [ ] 🤖 **No zoom affordance on desktop** `S` - Pinch-zoom works on touch; no mouse equivalent, in an app about looking closely.
- [ ] 🤖 **Fix stale version strings and test counts** `S` - Version headers and counts go stale every release; point docs at `npm test`.
- [ ] 🤖 **Codex compliance pair** `S` - Rename `memory/completed.md` to `changelog.md`; fold the Decisions section below into AGENTS.md (nearly duplicates it).

## 🔒 Decisions worth not reversing by accident
- `Comedian` (Cattelan, 2019) and the `Ecce Homo` restoration (2012) were dropped in v0.5: no free image exists on Commons and the app ships its images. `Black Square` and `Fountain` replaced them and serve the same "is this art?" provocation. Do not add them back without a licensed image.
- The A/B developer toggle for checkmark-slider submission, proposed in the old v0.3 plan, is deliberately not being built.
- **Sample thresholds are not decoration.** Every number in the thresholds block at the top of `app.js` has a reason recorded in [`memory/taste_profile_statistics.md`](memory/taste_profile_statistics.md). Lowering one to make the summary screen look fuller is the exact failure v0.7 existed to fix.
- **The community numbers are authored and the app says so.** Do not reword the about panel back into implying they are collected votes.

## Draft
Freeform scratch: half-formed ideas, questions to think about, things not yet worth a TODO line.

Completed items are archived in [`memory/completed.md`](memory/completed.md).
