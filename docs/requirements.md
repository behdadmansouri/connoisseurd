# Connoisseurd 🎨 - Product Requirements

## Vision
A highly visual web app for blind-rating famous paintings. It combines the
taste-tracking of Letterboxd with the gut-reaction mechanics of a neal.fun toy.

## Core Philosophy
- **Blind-first**: rate purely on gut reaction, before seeing artist, title or
  context. The art speaks for itself.
- **Progressive depth**: one punchy killer sentence, expanding into six axis
  sections on demand. No textbook dumps.
- **Premium aesthetic**: a modern gallery. Dark and light, high-contrast type,
  smooth micro-animations, the painting owning the screen.
- **The landing screen stays sparse.** Four lines and two buttons. Its job is to
  get someone rating, not to explain. Explanation belongs behind the collapsed
  "how this works" panel, and anything longer belongs in these docs. This was
  direct feedback on 2026-07-29 after a v0.5 draft added a paragraph of setup
  copy: the correct instinct is always to cut the intro, not to polish it.
- **The payoff is self-knowledge**, not a score. The point of rating twenty
  paintings is finding out something about yourself at the end.
- **Confidence is part of the claim.** Every card either earns its sentence or
  says what it is still waiting for. Uncertainty is content, not an omission.
  An app whose whole promise is self-knowledge cannot manufacture that
  knowledge out of noise, so a claim off four paintings has to read differently
  from the same claim off forty. This is stronger than the older "honest
  numbers" rule below, which only required a figure to agree with the graph
  beside it: local consistency is not support.
- **The crowd is authored, and the app says so.** Community averages,
  distributions and critic scores are hand-set per painting, not collected.
  Presenting them as votes would be the one place the app actively lies.

## Feature Requirements

### Rating mechanics
1. **Primary rating**: 1-10 slider. Keyboard accessible (1-9, 0 for ten, Enter
   to submit).
2. **Advanced axes**: an optional panel of five ACX-inspired dimensions, each a
   slider with a tooltip definition:
   - *Craft*: how hard would this be to make?
   - *Beauty*: how pleasing is it to look at, setting aside meaning?
   - *Emotion*: how strongly does it make you feel something?
   - *Intrigue*: how strange or original is it?
   - *Impact*: how much does it matter?
3. **Calibration**: while dragging, show other paintings you gave the same
   score, drawn from the whole saved profile rather than the current round.

### Reveal
1. **Scorecard**: your rating against the community average and the critical
   consensus. The public/critic gap is the interesting part and must be
   authored per painting, never generated.
2. **Distribution graph**: a soft area curve of the full community vote, with
   your rating marked. The curve's *shape* has to carry information: consensus
   works get a tight spike, polarizing works get a visible bimodal split.
3. **Axis comparison**: where you rated an axis, show your score against the
   community's for that axis.
4. **Content highlighting**: the artist's name is highlighted in the prose so
   unfamiliar names are easy to parse.
5. **Every axis section has real, specific text.** Generic filler is worse than
   showing nothing.

### Taste profile
Computed from the saved profile, no backend:
1. **Archetype**: a single label with the number behind it (Contrarian,
   Enthusiast, Hard Marker, Critic, Populist, Calibrated Eye).
2. **Hottest take**: the largest gap between you and the crowd.
3. **Critics or crowd**: whether your ordering tracks critical or popular
   opinion. If it tracks neither, say so rather than picking the less negative
   correlation.
4. **Movement and era affinity**: reported only where there are enough samples
   to mean anything.
5. **Axis lean**: which dimensions you reward relative to your own average.
6. **Recognition premium**: how much higher you score works you already knew.
   Asked as one optional question after each reveal, once the answer can no
   longer contaminate the blind rating. It is the only measure here that does
   not lean on the authored crowd, and it is the only one that tests the
   blind-first premise rather than assuming it.
7. **Every card states its own footing.** A card below its sample threshold
   renders as what it is waiting for ("two more Romantics and this says
   something"), not as silence and not as a confident sentence. Silence makes
   the app look empty; a confident sentence off two paintings makes it a liar.

### Persistence
1. Ratings survive a reload. Rounds are ten paintings, dealt unseen-first.
2. Erasing the profile is instant and fully reversible, with no confirmation
   dialog and no countdown on the undo.

### Non-functional
1. **No third-party requests at any point.** Fonts and images are local; the
   app works offline and from `file://`.
2. **Free-licensed images only.** The app redistributes what it ships.
3. **Zoom is never disabled.** It is an app about looking closely at paintings.
4. Honest numbers: any figure shown must agree with the graph beside it.

## Future / backend (v1.0+)
1. **User accounts**: taste profiles that survive a device change.
2. **Algorithmic feed**: serve paintings by fame, taste, or unseen status.
3. **The Letterboxd experience**: search for and log paintings seen in real life.
