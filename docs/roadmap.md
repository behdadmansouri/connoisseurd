# Connoisseurd 🎨 - Roadmap

## Phase 1: The Core Prototype (v0.x)
*Objective: Build a fully functional, highly polished static frontend to validate the core "blind rating" loop.*

- **v0.1**: Initial static site. Basic layout, 20 curated public-domain paintings, 1-10 rating buttons, progressive text reveal. *(Completed)*
- **v0.2**: Theming and UX overhaul. Added Light/Dark mode, replaced rating buttons with a tactile slider, introduced vertical distribution histograms, and grouped user/community scorecards. *(Completed)*
- **v0.3**: UI Polish and A/B Testing.
  - Implement a connected, soft-area distribution graph.
  - Redesign portrait-aspect-ratio painting layout (e.g., blurred background overlays).
  - Add "Checkmark" submission animations for the slider.
  - Fix ACX axes alignment, add tooltips for definitions, and make them sliders.
  - Add expandable paragraphs for *all* axes, and highlight artist names in the text.
  - Deploy to GitHub Pages.

## Phase 2: Community & Persistence (v1.0)
*Objective: Move beyond local state to persistent user accounts.*

- Introduce a lightweight backend (e.g., Supabase or Firebase).
- Users can create accounts to save their "Exhibitions" permanently.
- Actual community data collection (replacing the simulated normal distribution math).
- Search functionality to find and rate paintings seen in real life (the true "Letterboxd" experience).

## Phase 3: The Algorithm (v2.0)
*Objective: Scale the content and personalize the feed.*

- Integrate with Wikidata/Wikimedia APIs dynamically rather than relying on a static JSON file.
- Serve paintings algorithmically (e.g., starting with famous works, then tailoring to the user's revealed taste profile).
- Advanced social features (following friends, comparing taste overlap).
