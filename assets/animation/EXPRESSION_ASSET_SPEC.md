# Expression asset specification

## Locked source

- File: `assets/kurisu-particles.jpg`
- Size: `874 x 874`
- SHA-256: `53D0360A9BC097FA70A68269EFAF52498C02DF8013926DEBA8578325A0015CF5`
- This is the only permitted character and scene source.

Do not use other anime frames, game art, screenshots, redrawn characters, new
backgrounds, or newly generated character compositions.

## Invariants

- Keep the canvas at exactly 874 x 874 with no crop, resize, rotation, or camera shift.
- Preserve the face shape, hair silhouette, hair strands, eye color, skin tone,
  clothing, lab coat, tie, body pose, background collage, particles, lighting,
  contrast, and color grading.
- Edit only the smallest practical facial regions: brows, eyelids, pupils, cheeks,
  and mouth. A very small head/shoulder motion may be added later by the runtime,
  but must not be painted into a different pose.
- Save edited masters losslessly as PNG to avoid repeated JPEG artifacts.
- Every variant must align pixel-for-pixel when layered over the locked source.
- No text, subtitles, logos, watermarks, extra props, or new decorative effects.

## Eight expression variants

1. `01-standby.png`: neutral source expression; calm open eyes and closed mouth.
2. `02-listening.png`: eyes slightly more attentive, pupils centered toward the
   viewer, brows raised very subtly, mouth closed.
3. `03-thinking.png`: pupils glance slightly upward-left, one brow subtly lifted,
   lips closed and thoughtful; no head-pose change.
4. `04-speaking-calm.png`: same calm eyes, mouth slightly open for speech; no smile.
5. `05-tsundere.png`: gaze slightly averted, faint restrained cheek blush, brows
   mildly tense, small closed mouth; keep it subtle.
6. `06-angry.png`: brows lowered, eyes slightly narrowed, lips tense; no shouting,
   teeth, exaggerated symbols, or changed pose.
7. `07-softened.png`: brows and eyelids relaxed, gentler gaze, mouth softened toward
   neutral; no broad smile.
8. `08-warm-smile.png`: subtle closed-mouth smile and warm eyes; no teeth and no
   exaggerated expression.

## Animation use

- The expression PNGs are the visual masters for the eight runtime states.
- Any WebM loop must be derived from the matching PNG and the locked source only.
- Motion is limited to slow breathing, blink, pupil shift, mouth movement, and very
  small runtime transforms. Do not synthesize a different character, outfit, scene,
  or camera angle.
- Keep the existing manifest state names and stable WebM paths. The CSS fallback
  remains active until a matching derived clip is present and marked `ready: true`.
