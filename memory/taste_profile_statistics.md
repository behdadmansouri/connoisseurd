---
name: taste_profile_statistics
description: "How the taste profile decides whether it has enough evidence to say something, and why each threshold is where it is"
metadata:
  type: project
  updated: 2026-08-08
---

# The taste profile's statistical model

The taste profile is the app's whole payoff, so it is the part most tempted to
overclaim. `docs/requirements.md` binds it with **confidence is part of the
claim**: every card either earns its sentence or says what it is still waiting
for. This file records *why* each threshold sits where it does, because the
numbers look arbitrary without the reasoning and the next person to touch them
will otherwise lower them to make the screen look fuller.

All thresholds live in one block at the top of `app.js`, and `tests/test.js`
pins both sides of each gate: a card must be pending below the line and present
at it.

## The thresholds

| Constant | Value | Why |
|---|---|---|
| `MIN_FOR_ARCHETYPE` | 5 | Below this the app says "Still looking" rather than labelling a person off four paintings. |
| `MIN_FOR_CORRELATION` | 8 | `pearson` is *defined* at n=3 and meaningless there. A round is 10. |
| `MIN_PER_MOVEMENT` | 3 | Was 2. A mean of two paintings is not an affinity. |
| `MIN_PER_AXIS` | 3 | An axis nudged once is not a lean. The old gate was "two axes touched at all", so one painting could produce the card. |
| `CONTRARIAN_SPREAD` | 2.0 | Applied to `gapSpread`, not `meanAbsGap`. See below. |
| `ERA_R` | 0.35 | Was 0.25, which fired on noise. |

`correlationMargin(n) = max(0.15, 1.2 / sqrt(n - 3))` gates the Critic vs
Populist call. It is a guard, not a significance test: `rCritic` and `rCrowd`
correlate the same ratings against two columns that are themselves correlated,
so the sampling variance of their difference is large. The old fixed 0.15 cutoff
fired confidently after a single round.

## Three traps specific to this data

**Distance from the crowd is not disagreement.** Crowd averages run 3.2 to 9.4
and skew high, so a rater who gives everything a flat 6 sits about 2 points from
consensus while disagreeing with nobody about the ordering. `meanAbsGap` called
that person The Contrarian. `gapSpread`, the mean absolute deviation of the gaps
from their own mean, measures scatter around the rater's own level and does not.

**Critic ratings are range-restricted.** 34 of 40 are >= 8.5, mean 8.88. That
attenuates `rCritic` relative to `rCrowd` and biases the Critic/Populist call
toward Populist. Nothing corrects for it; the honest response is the wider
margin above. The same cutoff is why "The Canon" mode is 85% of the Discover
deck, so the two landing modes are nearly identical in practice. That one is
still open.

**Movements are mostly singletons.** 40 paintings across 26 movements; 18 sit
alone and can never contribute. Only 8 movements have n >= 2 across the whole
set. At `MIN_PER_MOVEMENT = 3` the card is a repeat-play reward, which is why it
renders as "1 more High Renaissance painting and this can say something" rather
than not rendering.

## Years

`parseYear` handles "1889", "c. 1665", "1884-1886" (takes the start) and
"c. 1350 BC" (negative). The old version stripped non-digits and took the first
four, which placed the only BC work, the Nebamun tomb painting, at +1350 AD.
It did not read as an outlier: it landed mid-range and quietly corrupted the era
correlation for anyone who saw it. A test now asserts every shipped year parses
into a plausible range.

## Percentiles

`percentileRank` is midrank: votes strictly below plus half the ties. Ties are
the largest bucket in a 1-to-10 distribution, so the old strictly-below count
understated by their full weight. A perfect 10 on The Starry Night reported
"kinder than 46% of voters".

## Related

- [[double_lock_in]] is the other class of bug this release fixed.
- [[image_licensing]] for why the image set is constrained the way it is.
