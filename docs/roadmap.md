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

- **v0.6**: Content and sharing. *(Completed 2026-07-29)*
  - Grew the set from 23 to 40 paintings, each with six authored paragraphs and
    seven authored scores. The additions deliberately widen the range the
    profile can measure: Ancient Egypt and Song-dynasty China at one end,
    Rococo, Neoclassicism, Realism, Symbolism and Tonalism filling gaps in the
    middle, and works chosen for a large public/critic gap (Olympia at 7.0
    against 9.5) so the critic-vs-crowd axis has something to detect.
  - Image attribution now renders on every reveal, baked in at build time.
  - Landing screen gained a collapsed "how this works" panel.
  - Taste profile can be saved as a 1200x630 PNG, drawn on canvas so the app
    keeps its zero runtime dependencies.

## Next up (v0.7)

Small, shippable, no backend required.

- **Deploy to GitHub Pages.** The only thing between this and a public URL is
  pushing it. Nothing needs building.
- **A shareable permalink.** The PNG travels but does not link back. Encoding a
  profile into a URL hash would let one person's result open in another
  person's browser, which is the cheapest possible version of the social
  feature in Phase 2.
- **Per-axis reveal comparison in the profile**, not just the round. The axis
  lean card is the most interesting output and currently the least visual.
- **Keyboard support on the summary screen.** The rating loop is fully
  keyboard-driven and then it stops.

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
