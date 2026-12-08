# Mama

Mama, the app's animated grandmother, in 16 poses: one Lottie file per pose, played by the `Mama` component (`apps/mobile/components/mama.tsx`).

**Props the consumer provides:** `pose` (one of the 16 keys), `size` in points (default 160), optional `loop` to override the pose's default, `onDone` for play-once poses, and an `accessibilityLabel` only when there is no caption beside her.

**Use** one Mama per screen, centred, with one caption line under her (`caption` or `body`, `space-2` gap). Pick the pose from the Pose library table in the README by the moment, not by mood.

**Do** play "plays once" poses a single time and move on (`onDone`). **Do** let loading poses run as long as the wait. **Don't** shrink her under 56pt, put her on `brand`, category colors or photos, mirror anything but `point`, or stack two animations on one screen.
