# Creative Powerhouse — fresh mind, every video

Problem: generation kept producing the same type of video.

Powerhouse (`src/lib/powerhouse.ts`) fixes that with:

- **Diversity memory** — recent concepts (niche, topic, hook, archetype,
  format, structure, pacing, visual grammar, captions, music) persisted on
  the workspace as `conceptHistory` and mirrored in the browser.
- **Candidate pool** — 48 concepts across 12 archetypes (story, myth-bust,
  challenge, list, before/after, POV, experiment, confession, comparison,
  tutorial, original reaction, trendsetter), seeded and reproducible.
- **Novelty scoring** — internal diversity 0–100 versus recent history,
  with cooldowns: the last 3 videos penalise shared dimensions hardest.
  It is not an engagement prediction and is labelled as such.
- **Levels** — Balanced / Fresh / Wild control how hard novelty is weighted.
- **Instructions box** (Create + Full Auto, optional) — user instructions
  are the highest creative constraint and override Powerhouse defaults;
  "avoid X" is parsed and honoured in candidate filtering. Empty means a
  free mind, bounded only by law, honesty and human approval.
- **Another idea** — searches until niche AND archetype differ from the
  previous concept with diversity ≥55.
- **Repetition critique** — exact duplicates are blocked in selection;
  similar concepts get an advisory in the draft's repair trail.

Process panel shows the Powerhouse pick, diversity score and whether
instructions led. Drafts persist `powerhouse` + `instructions`.
