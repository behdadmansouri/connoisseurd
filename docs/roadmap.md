# Connoisseurd 🎨 - Roadmap

## Phase 1: The Core Prototype (v0.x)
*Objective: a polished static frontend that validates the blind-rating loop.*

- **v0.1**: Initial static site. 20 paintings, 1-10 buttons, progressive text reveal. *(Completed)*
- **v0.2**: Theming and UX overhaul. Light/dark, slider rating, distribution histograms, grouped scorecard. *(Completed)*
- **v0.3**: UI polish. Soft area distribution graph, artist-name highlighting, ACX axes as sliders with tooltips, pill metadata tags. *(Completed, folded into v0.4/v0.5)*
- **v0.4**: Offline data loading, Discover/Letterboxd mode split, critic ratings on the scorecard. *(Completed)*
- **v0.5**: The taste profile release. *(Completed 2026-07-29)*
  - Repaired the image pipeline: 15 of 23 paintings had been shipping as saved HTML error pages, and the working set was 646MB.
  - Replaced randomised critic and axis scores with authored ones, and gave each painting a polarization score so the distribution graph distinguishes consensus from a knife fight.
  - Summary screen computes a real taste profile: divergence from the crowd, critic vs popular alignment, movement and era affinity, ACX axis lean, and an archetype.
  - localStorage persistence, unseen-first ten-painting rounds, working share, manual theme toggle, self-hosted fonts.
  - Test suite went from 3 assertions to 58.

## Next up (v0.6)

Small, shippable, no backend required.

- **Deploy to GitHub Pages.** The only thing between this and a public URL is
  pushing it. Nothing needs building.
- **An "about the philosophy" panel** on the landing screen, Wordle-style, for
  first-time visitors. Carried over from the v0.3 plan and still unbuilt. Keep
  it behind a link: the landing screen is deliberately sparse.
- **More paintings.** 23 is enough for two rounds before repeats start. The
  content pipeline is the bottleneck, not the code: each painting needs six
  authored paragraphs and seven authored scores. 40 would make the profile
  meaningfully sharper.
- **Share as an image.** Text on the clipboard works but nobody posts text.
  A canvas-rendered card of the archetype plus the hottest take would travel.

Deliberately not doing: the A/B developer toggle for the checkmark-slider
submission from the old v0.3 plan. It was an open question that never got
answered, and a permanent dev toggle in the corner is not worth the surface
area. The current lock-in button works.

## Phase 2: Community & Persistence (v1.0)
*Objective: move beyond one browser's localStorage.*

- Lightweight backend (Supabase or Firebase).
- Accounts, so an Exhibition survives a device change.
- Real community data, replacing the authored distributions. Note that the
  authored numbers are load-bearing today: swapping in real votes means
  rewriting the polarization model in `scripts/generate_data.js`, not just
  changing a data source.
- Search, to find and log paintings seen in real life.

## Phase 3: The Algorithm (v2.0)
*Objective: scale the content and personalise the feed.*

- Pull from Wikidata/Wikimedia dynamically rather than a static file.
- Serve paintings algorithmically, starting from fame and tailoring to the
  revealed taste profile.
- Social features: follow friends, compare taste overlap.
