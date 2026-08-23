---
name: double_lock_in
description: "Why lock-in needs a latch and not a cleared flag: the screen does not change for 500ms after a rating is committed"
metadata:
  type: project
  updated: 2026-08-08
---

# The lock-in window is 500ms of live painting screen

`handleLockIn` records the rating, then waits `LOCK_IN_MS` (500) before swapping
to the reveal, so the "✓ Locked" state is visible. For that half second the
painting screen is still active and still fully interactive.

Every guard written against this has been too weak, in order:

1. **"Being on the painting screen is the guard."** It is not, because the swap
   is inside the timeout. CSS `pointer-events: none` on `.btn.locked` blocked
   the mouse, which is why this looked fixed for two versions. The keyboard
   path calls `handleLockIn()` directly and never touches the button.
2. **Clearing `state.sliderInteracted`.** Stops a repeated Enter. Does not stop
   anything that moves the slider again, because `handlePrimaryInput` sets the
   flag straight back to true. Typing "8, Enter, 9, Enter" quickly still
   recorded the same painting twice and listed it twice on the summary.
3. **`state.awaitingReveal`, a latch cleared only by `loadCurrentPainting`.**
   Checked in both `handleLockIn` and `handlePrimaryInput`. This is the current
   fix.

**How to apply:** any new interaction added to the painting screen has to
respect `state.awaitingReveal`, not just `state.screen`. A guard that depends on
the screen having changed is wrong here by construction.

**How it was found, both times:** by driving the real app, not by the test
suite. Version 2 above passed a test written specifically for version 1's bug,
because that test only pressed Enter twice. Note that the two guards now cover
each other, so removing either one alone still passes: the regression test only
fails with both removed.

Related: [[taste_profile_statistics]].
