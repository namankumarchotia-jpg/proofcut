/**
 * Per-niche distilled Knowledge Book entries — ONLY the five niches that
 * reached n=3 on 8 Dec 2026 (comedy-sketch, dating-relationships,
 * home-interior-diy, pets-animals, travel-destinations), computed from
 * the 47 profiles in knowledge-base/youtube/<category>/ (app copy:
 * ./distilledProfiles). Every other niche is n<=2 (health-wellness n=0,
 * Huberman missing) and deliberately has NO per-niche entry.
 *
 * Honesty constraint: each n=3 set is three videos by ONE master creator,
 * so these are creator patterns, not niche-wide rules. The name and the
 * second patternRule say so (the Stage 2 prompt only carries the first
 * two patternRules). Median+range are reported because means at n=3 are
 * outlier-sensitive (e.g. comedy 3.5s/4.5s/29.0s). Long-form sources
 * (>=5min) and unrecorded durations are labelled per video. Licence
 * unknown for every entry. Regenerate/extend only via
 * docs/distillation/AGGREGATION_RUNBOOK_2026-12-09.md after a batch day;
 * never invent a profile or metric.
 */
import type { KnowledgeBookEntry } from './knowledgeBook';

export const PER_NICHE_KNOWLEDGE_BOOK_ENTRIES: KnowledgeBookEntry[] = [
  {
    "id": "kb-distilled-niche-comedy-sketch-n3",
    "name": "Distilled: Khaby Lame — Comedy & Sketch pacing (n=3, one creator)",
    "aliases": [
      "comedy-sketch pacing n=3",
      "khaby lame pacing n=3"
    ],
    "entryType": "editing_method",
    "category": "Distilled Editing Patterns (Gemini-measured)",
    "sourceHandle": "Khaby Lame",
    "sourcePostId": "EdYITBycizU, YQAweIj8lWs, gl5IyDR9s5U",
    "sourceLabel": "Khaby Lame — Comedy & Sketch — https://www.youtube.com/watch?v=EdYITBycizU (28s, short-form <5min, model gemini-3-flash-preview, 4.5s avg shot, 11.1 cuts/min, slow, on-beat); Khaby Lame — Comedy & Sketch — https://www.youtube.com/watch?v=YQAweIj8lWs (17s, short-form <5min, model gemini-3-flash-preview, 3.5s avg shot, 13.7 cuts/min, medium, off-beat); Khaby Lame — Comedy & Sketch — https://www.youtube.com/watch?v=gl5IyDR9s5U (duration not recorded, model gemini-3-flash-preview, 29s avg shot, 1.03 cuts/min, slow, off-beat)",
    "sourceUrl": "https://www.youtube.com/watch?v=EdYITBycizU",
    "licence": "licence unknown",
    "whereItComesFrom": "Gemini video analysis of 3 YouTube videos by Khaby Lame (comedy-sketch) on 8 Dec 2026; profiles in knowledge-base/youtube/comedy-sketch/. n=3 videos, all by one creator (Khaby Lame) — a creator pattern, NOT a comedy-sketch niche-wide rule; do not generalise to other creators. All source URLs: https://www.youtube.com/watch?v=EdYITBycizU, https://www.youtube.com/watch?v=YQAweIj8lWs, https://www.youtube.com/watch?v=gl5IyDR9s5U",
    "whatItDoes": "Measured across 3 videos by Khaby Lame: median 4.5s average shot (range 3.5-29s; mean 12.33s is outlier-sensitive at n=3, prefer median+range), median 11.1 cuts/min (range 1.03-13.7). Pacing labels: {'slow': 2, 'medium': 1}. Music sync: {'on-beat': 1, 'off-beat': 2}. Transitions: hard cut (3/3). Caption-less (empty captionStyle) in 2/3. Duration not recorded for: gl5IyDR9s5U; source length not claimed for it. All other sources short-form <5min.",
    "whenToUseIt": "Use only as a Khaby Lame-style starting point for Comedy & Sketch reels, checked against the per-video profiles; wide range at n=3 means format/length drives pacing more than niche. n=3 videos, all by one creator (Khaby Lame) — a creator pattern, NOT a comedy-sketch niche-wide rule; do not generalise to other creators.",
    "keywords": [
      "distilled",
      "gemini-measured",
      "n=3",
      "one creator",
      "comedy-sketch",
      "pacing"
    ],
    "patternRules": [
      "Median 4.5s avg shot, range 3.5-29s; median 11.1 cuts/min, range 1.03-13.7 (n=3, Khaby Lame)",
      "n=3 videos, all by one creator (Khaby Lame) — a creator pattern, NOT a comedy-sketch niche-wide rule; do not generalise to other creators",
      "Transitions measured: hard cut (3/3); music sync {'on-beat': 1, 'off-beat': 2}; pacing labels {'slow': 2, 'medium': 1} (n=3)",
      "Caption-less in 2/3 as measured. Duration not recorded for: gl5IyDR9s5U; source length not claimed for it. All other sources short-form <5min.",
      "Source: 3 videos by Khaby Lame analysed 8 Dec 2026, models gemini-3-flash-preview; licence unknown"
    ],
    "searchKeywords": "comedy-sketch"
  },
  {
    "id": "kb-distilled-niche-dating-relationships-n3",
    "name": "Distilled: Matthew Hussey — Dating & Relationships pacing (n=3, one creator)",
    "aliases": [
      "dating-relationships pacing n=3",
      "matthew hussey pacing n=3"
    ],
    "entryType": "editing_method",
    "category": "Distilled Editing Patterns (Gemini-measured)",
    "sourceHandle": "Matthew Hussey",
    "sourcePostId": "XuRIk-t_sLo, _RPT8lZbRJQ, tIw1G-C-Iww",
    "sourceLabel": "Matthew Hussey — Dating & Relationships — https://www.youtube.com/watch?v=XuRIk-t_sLo (24s, short-form <5min, model gemini-3-flash-preview, 5.2s avg shot, 9.23 cuts/min, slow, off-beat); Matthew Hussey — Dating & Relationships — https://www.youtube.com/watch?v=_RPT8lZbRJQ (18s, short-form <5min, model gemini-3-flash-preview, 5.67s avg shot, 7.06 cuts/min, slow, off-beat); Matthew Hussey — Dating & Relationships — https://www.youtube.com/watch?v=tIw1G-C-Iww (1042s, long-form >=5min, model gemini-3-flash-preview, 1.9s avg shot, 31 cuts/min, fast, on-beat)",
    "sourceUrl": "https://www.youtube.com/watch?v=XuRIk-t_sLo",
    "licence": "licence unknown",
    "whereItComesFrom": "Gemini video analysis of 3 YouTube videos by Matthew Hussey (dating-relationships) on 8 Dec 2026; profiles in knowledge-base/youtube/dating-relationships/. n=3 videos, all by one creator (Matthew Hussey) — a creator pattern, NOT a dating-relationships niche-wide rule; do not generalise to other creators. All source URLs: https://www.youtube.com/watch?v=XuRIk-t_sLo, https://www.youtube.com/watch?v=_RPT8lZbRJQ, https://www.youtube.com/watch?v=tIw1G-C-Iww",
    "whatItDoes": "Measured across 3 videos by Matthew Hussey: median 5.2s average shot (range 1.9-5.67s; mean 4.26s is outlier-sensitive at n=3, prefer median+range), median 9.23 cuts/min (range 7.06-31). Pacing labels: {'slow': 2, 'fast': 1}. Music sync: {'off-beat': 2, 'on-beat': 1}. Transitions: hard cut (3/3), zoom cut (1/3), crossfade (1/3). Caption-less (empty captionStyle) in 0/3. Long-form source(s) >=5min: tIw1G-C-Iww; that pacing reflects long-form editing, not reel pacing. All other sources short-form <5min.",
    "whenToUseIt": "Use only as a Matthew Hussey-style starting point for Dating & Relationships reels, checked against the per-video profiles; wide range at n=3 means format/length drives pacing more than niche. n=3 videos, all by one creator (Matthew Hussey) — a creator pattern, NOT a dating-relationships niche-wide rule; do not generalise to other creators.",
    "keywords": [
      "distilled",
      "gemini-measured",
      "n=3",
      "one creator",
      "dating-relationships",
      "pacing"
    ],
    "patternRules": [
      "Median 5.2s avg shot, range 1.9-5.67s; median 9.23 cuts/min, range 7.06-31 (n=3, Matthew Hussey)",
      "n=3 videos, all by one creator (Matthew Hussey) — a creator pattern, NOT a dating-relationships niche-wide rule; do not generalise to other creators",
      "Transitions measured: hard cut (3/3), zoom cut (1/3), crossfade (1/3); music sync {'off-beat': 2, 'on-beat': 1}; pacing labels {'slow': 2, 'fast': 1} (n=3)",
      "Caption-less in 0/3 as measured. Long-form source(s) >=5min: tIw1G-C-Iww; that pacing reflects long-form editing, not reel pacing. All other sources short-form <5min.",
      "Source: 3 videos by Matthew Hussey analysed 8 Dec 2026, models gemini-3-flash-preview; licence unknown"
    ],
    "searchKeywords": "dating-relationships"
  },
  {
    "id": "kb-distilled-niche-home-interior-diy-n3",
    "name": "Distilled: Shea McGee — Home & Interior / DIY pacing (n=3, one creator)",
    "aliases": [
      "home-interior-diy pacing n=3",
      "shea mcgee pacing n=3"
    ],
    "entryType": "editing_method",
    "category": "Distilled Editing Patterns (Gemini-measured)",
    "sourceHandle": "Shea McGee",
    "sourcePostId": "BT2ARyMGTPY, QkFI-NDnRak, vst1ykg6HYE",
    "sourceLabel": "Shea McGee — Home & Interior / DIY — https://www.youtube.com/watch?v=BT2ARyMGTPY (1437s, long-form >=5min, model gemini-3-flash-preview, 3.6s avg shot, 16.7 cuts/min, medium, off-beat); Shea McGee — Home & Interior / DIY — https://www.youtube.com/watch?v=QkFI-NDnRak (17s, short-form <5min, model gemini-3.1-flash-lite, 1.5s avg shot, 40 cuts/min, fast, off-beat); Shea McGee — Home & Interior / DIY — https://www.youtube.com/watch?v=vst1ykg6HYE (17s, short-form <5min, model gemini-3-flash-preview, 1.07s avg shot, 56.25 cuts/min, fast, on-beat)",
    "sourceUrl": "https://www.youtube.com/watch?v=BT2ARyMGTPY",
    "licence": "licence unknown",
    "whereItComesFrom": "Gemini video analysis of 3 YouTube videos by Shea McGee (home-interior-diy) on 8 Dec 2026; profiles in knowledge-base/youtube/home-interior-diy/. n=3 videos, all by one creator (Shea McGee) — a creator pattern, NOT a home-interior-diy niche-wide rule; do not generalise to other creators. All source URLs: https://www.youtube.com/watch?v=BT2ARyMGTPY, https://www.youtube.com/watch?v=QkFI-NDnRak, https://www.youtube.com/watch?v=vst1ykg6HYE",
    "whatItDoes": "Measured across 3 videos by Shea McGee: median 1.5s average shot (range 1.07-3.6s; mean 2.06s is outlier-sensitive at n=3, prefer median+range), median 40 cuts/min (range 16.7-56.25). Pacing labels: {'medium': 1, 'fast': 2}. Music sync: {'off-beat': 2, 'on-beat': 1}. Transitions: hard cut (3/3), crossfade (1/3). Caption-less (empty captionStyle) in 2/3. Long-form source(s) >=5min: BT2ARyMGTPY; that pacing reflects long-form editing, not reel pacing. All other sources short-form <5min.",
    "whenToUseIt": "Use only as a Shea McGee-style starting point for Home & Interior / DIY reels, checked against the per-video profiles; wide range at n=3 means format/length drives pacing more than niche. n=3 videos, all by one creator (Shea McGee) — a creator pattern, NOT a home-interior-diy niche-wide rule; do not generalise to other creators.",
    "keywords": [
      "distilled",
      "gemini-measured",
      "n=3",
      "one creator",
      "home-interior-diy",
      "pacing"
    ],
    "patternRules": [
      "Median 1.5s avg shot, range 1.07-3.6s; median 40 cuts/min, range 16.7-56.25 (n=3, Shea McGee)",
      "n=3 videos, all by one creator (Shea McGee) — a creator pattern, NOT a home-interior-diy niche-wide rule; do not generalise to other creators",
      "Transitions measured: hard cut (3/3), crossfade (1/3); music sync {'off-beat': 2, 'on-beat': 1}; pacing labels {'medium': 1, 'fast': 2} (n=3)",
      "Caption-less in 2/3 as measured. Long-form source(s) >=5min: BT2ARyMGTPY; that pacing reflects long-form editing, not reel pacing. All other sources short-form <5min.",
      "Source: 3 videos by Shea McGee analysed 8 Dec 2026, models gemini-3-flash-preview, gemini-3.1-flash-lite; licence unknown"
    ],
    "searchKeywords": "home-interior-diy"
  },
  {
    "id": "kb-distilled-niche-pets-animals-n3",
    "name": "Distilled: Jiffpom — Pets & Animals pacing (n=3, one creator)",
    "aliases": [
      "pets-animals pacing n=3",
      "jiffpom pacing n=3"
    ],
    "entryType": "editing_method",
    "category": "Distilled Editing Patterns (Gemini-measured)",
    "sourceHandle": "Jiffpom",
    "sourcePostId": "VtepSb_2fCY, XBvhlMLoFrs, eq59IWfCCRU",
    "sourceLabel": "Jiffpom — Pets & Animals — https://www.youtube.com/watch?v=VtepSb_2fCY (15s, short-form <5min, model gemini-3-flash-preview, 15s avg shot, 0 cuts/min, slow, off-beat); Jiffpom — Pets & Animals — https://www.youtube.com/watch?v=XBvhlMLoFrs (15s, short-form <5min, model gemini-3-flash-preview, 2.5s avg shot, 24 cuts/min, medium, on-beat); Jiffpom — Pets & Animals — https://www.youtube.com/watch?v=eq59IWfCCRU (15s, short-form <5min, model gemini-3-flash-preview, 7.5s avg shot, 4 cuts/min, slow, off-beat)",
    "sourceUrl": "https://www.youtube.com/watch?v=VtepSb_2fCY",
    "licence": "licence unknown",
    "whereItComesFrom": "Gemini video analysis of 3 YouTube videos by Jiffpom (pets-animals) on 8 Dec 2026; profiles in knowledge-base/youtube/pets-animals/. n=3 videos, all by one creator (Jiffpom) — a creator pattern, NOT a pets-animals niche-wide rule; do not generalise to other creators. All source URLs: https://www.youtube.com/watch?v=VtepSb_2fCY, https://www.youtube.com/watch?v=XBvhlMLoFrs, https://www.youtube.com/watch?v=eq59IWfCCRU",
    "whatItDoes": "Measured across 3 videos by Jiffpom: median 7.5s average shot (range 2.5-15s; mean 8.33s is outlier-sensitive at n=3, prefer median+range), median 4 cuts/min (range 0-24). Pacing labels: {'slow': 2, 'medium': 1}. Music sync: {'off-beat': 2, 'on-beat': 1}. Transitions: hard cut (2/3). Caption-less (empty captionStyle) in 3/3. All other sources short-form <5min.",
    "whenToUseIt": "Use only as a Jiffpom-style starting point for Pets & Animals reels, checked against the per-video profiles; wide range at n=3 means format/length drives pacing more than niche. n=3 videos, all by one creator (Jiffpom) — a creator pattern, NOT a pets-animals niche-wide rule; do not generalise to other creators.",
    "keywords": [
      "distilled",
      "gemini-measured",
      "n=3",
      "one creator",
      "pets-animals",
      "pacing"
    ],
    "patternRules": [
      "Median 7.5s avg shot, range 2.5-15s; median 4 cuts/min, range 0-24 (n=3, Jiffpom)",
      "n=3 videos, all by one creator (Jiffpom) — a creator pattern, NOT a pets-animals niche-wide rule; do not generalise to other creators",
      "Transitions measured: hard cut (2/3); music sync {'off-beat': 2, 'on-beat': 1}; pacing labels {'slow': 2, 'medium': 1} (n=3)",
      "Caption-less in 3/3 as measured. All other sources short-form <5min.",
      "Source: 3 videos by Jiffpom analysed 8 Dec 2026, models gemini-3-flash-preview; licence unknown"
    ],
    "searchKeywords": "pets-animals"
  },
  {
    "id": "kb-distilled-niche-travel-destinations-n3",
    "name": "Distilled: Murad Osmann — Travel & Destinations pacing (n=3, one creator)",
    "aliases": [
      "travel-destinations pacing n=3",
      "murad osmann pacing n=3"
    ],
    "entryType": "editing_method",
    "category": "Distilled Editing Patterns (Gemini-measured)",
    "sourceHandle": "Murad Osmann",
    "sourcePostId": "bUqeZPpjIb0, lwReWlXl2Eo, o4q_QBdUxW0",
    "sourceLabel": "Murad Osmann — Travel & Destinations — https://www.youtube.com/watch?v=bUqeZPpjIb0 (17s, short-form <5min, model gemini-3-flash-preview, 1.9s avg shot, 31.5 cuts/min, fast, on-beat); Murad Osmann — Travel & Destinations — https://www.youtube.com/watch?v=lwReWlXl2Eo (86s, short-form <5min, model gemini-3-flash-preview, 1.3s avg shot, 45 cuts/min, fast, on-beat); Murad Osmann — Travel & Destinations — https://www.youtube.com/watch?v=o4q_QBdUxW0 (14s, short-form <5min, model gemini-3-flash-preview, 2.8s avg shot, 17.1 cuts/min, medium, on-beat)",
    "sourceUrl": "https://www.youtube.com/watch?v=bUqeZPpjIb0",
    "licence": "licence unknown",
    "whereItComesFrom": "Gemini video analysis of 3 YouTube videos by Murad Osmann (travel-destinations) on 8 Dec 2026; profiles in knowledge-base/youtube/travel-destinations/. n=3 videos, all by one creator (Murad Osmann) — a creator pattern, NOT a travel-destinations niche-wide rule; do not generalise to other creators. All source URLs: https://www.youtube.com/watch?v=bUqeZPpjIb0, https://www.youtube.com/watch?v=lwReWlXl2Eo, https://www.youtube.com/watch?v=o4q_QBdUxW0",
    "whatItDoes": "Measured across 3 videos by Murad Osmann: median 1.9s average shot (range 1.3-2.8s; mean 2s is outlier-sensitive at n=3, prefer median+range), median 31.5 cuts/min (range 17.1-45). Pacing labels: {'fast': 2, 'medium': 1}. Music sync: {'on-beat': 3}. Transitions: hard cut (3/3), match cut (1/3), jump cut (1/3). Caption-less (empty captionStyle) in 3/3. All other sources short-form <5min.",
    "whenToUseIt": "Use only as a Murad Osmann-style starting point for Travel & Destinations reels, checked against the per-video profiles; wide range at n=3 means format/length drives pacing more than niche. n=3 videos, all by one creator (Murad Osmann) — a creator pattern, NOT a travel-destinations niche-wide rule; do not generalise to other creators.",
    "keywords": [
      "distilled",
      "gemini-measured",
      "n=3",
      "one creator",
      "travel-destinations",
      "pacing"
    ],
    "patternRules": [
      "Median 1.9s avg shot, range 1.3-2.8s; median 31.5 cuts/min, range 17.1-45 (n=3, Murad Osmann)",
      "n=3 videos, all by one creator (Murad Osmann) — a creator pattern, NOT a travel-destinations niche-wide rule; do not generalise to other creators",
      "Transitions measured: hard cut (3/3), match cut (1/3), jump cut (1/3); music sync {'on-beat': 3}; pacing labels {'fast': 2, 'medium': 1} (n=3)",
      "Caption-less in 3/3 as measured. All other sources short-form <5min.",
      "Source: 3 videos by Murad Osmann analysed 8 Dec 2026, models gemini-3-flash-preview; licence unknown"
    ],
    "searchKeywords": "travel-destinations"
  }
];
