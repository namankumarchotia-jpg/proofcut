/**
 * Per-niche distilled Knowledge Book entries — ONLY niches that reached
 * n=3 (13 niches as of the 9 Dec 2026 batch: beauty-skincare,
 * career-corporate-life, cars-automotive, comedy-sketch,
 * dating-relationships, education-learning, fashion-styling,
 * food-quick-recipes, gaming, home-interior-diy, pets-animals,
 * science-fun-facts, travel-destinations), computed from the 62 profiles
 * in knowledge-base/youtube/<category>/ (app copy: ./distilledProfiles).
 * Every other niche is n<=2 and deliberately has NO per-niche entry;
 * health-wellness is n=1 (one 35s Huberman short, 9 Dec 2026; the
 * Huberman original is still missing) — thin standalone evidence, no
 * niche rule claimed.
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
  },
  {
    "id": "kb-distilled-niche-beauty-skincare-n3",
    "name": "Distilled: Huda Kattan — Beauty & Skincare pacing (n=3, one creator)",
    "aliases": [
      "beauty-skincare pacing n=3",
      "huda kattan pacing n=3"
    ],
    "entryType": "editing_method",
    "category": "Distilled Editing Patterns (Gemini-measured)",
    "sourceHandle": "Huda Kattan",
    "sourcePostId": "Ps-HlfBVfuU, 3qyPXUFD8ew, i564Y8UnSbE",
    "sourceLabel": "Huda Kattan — Beauty & Skincare — https://www.youtube.com/watch?v=Ps-HlfBVfuU (970s, long-form >=5min, model gemini-3-flash-preview, 2.6s avg shot, 23 cuts/min, medium, off-beat); Huda Kattan — Beauty & Skincare — https://www.youtube.com/watch?v=3qyPXUFD8ew (16s, short-form <5min, model gemini-3-flash-preview, 1.15s avg shot, 48 cuts/min, fast, on-beat); Huda Kattan — Beauty & Skincare — https://www.youtube.com/watch?v=i564Y8UnSbE (37s, short-form <5min, model gemini-3-flash-preview, 4.2s avg shot, 14.2 cuts/min, slow, off-beat)",
    "sourceUrl": "https://www.youtube.com/watch?v=Ps-HlfBVfuU",
    "licence": "licence unknown",
    "whereItComesFrom": "Gemini video analysis of 3 YouTube videos by Huda Kattan (beauty-skincare) on 8-9 Dec 2026; profiles in knowledge-base/youtube/beauty-skincare/. n=3 videos, all by one creator (Huda Kattan) — a creator pattern, NOT a beauty-skincare niche-wide rule; do not generalise to other creators. All source URLs: https://www.youtube.com/watch?v=Ps-HlfBVfuU, https://www.youtube.com/watch?v=3qyPXUFD8ew, https://www.youtube.com/watch?v=i564Y8UnSbE",
    "whatItDoes": "Measured across 3 videos by Huda Kattan: median 2.6s average shot (range 1.15-4.2s; mean 2.65s is outlier-sensitive at n=3, prefer median+range), median 23 cuts/min (range 14.2-48). Pacing labels: {'medium': 1, 'fast': 1, 'slow': 1}. Music sync: {'off-beat': 2, 'on-beat': 1}. Transitions: hard cut (3/3), crossfade (1/3), color wipe (1/3), zoom cut (1/3). Caption-less (empty captionStyle) in 1/3. Long-form source(s) >=5min: Ps-HlfBVfuU; that pacing reflects long-form editing, not reel pacing.",
    "whenToUseIt": "Use only as a Huda Kattan-style starting point for Beauty & Skincare reels, checked against the per-video profiles; wide range at n=3 means format/length drives pacing more than niche. n=3 videos, all by one creator (Huda Kattan) — a creator pattern, NOT a beauty-skincare niche-wide rule; do not generalise to other creators.",
    "keywords": [
      "distilled",
      "gemini-measured",
      "n=3",
      "one creator",
      "beauty-skincare",
      "pacing"
    ],
    "patternRules": [
      "Median 2.6s avg shot, range 1.15-4.2s; median 23 cuts/min, range 14.2-48 (n=3, Huda Kattan)",
      "n=3 videos, all by one creator (Huda Kattan) — a creator pattern, NOT a beauty-skincare niche-wide rule; do not generalise to other creators",
      "Transitions measured: hard cut (3/3), crossfade (1/3), color wipe (1/3), zoom cut (1/3); music sync {'off-beat': 2, 'on-beat': 1}; pacing labels {'medium': 1, 'fast': 1, 'slow': 1} (n=3)",
      "Caption-less in 1/3 as measured. Long-form source(s) >=5min: Ps-HlfBVfuU; that pacing reflects long-form editing, not reel pacing.",
      "Source: 3 videos by Huda Kattan analysed 8-9 Dec 2026, models gemini-3-flash-preview; licence unknown"
    ],
    "searchKeywords": "beauty-skincare"
  },
  {
    "id": "kb-distilled-niche-career-corporate-life-n3",
    "name": "Distilled: Corporate Natalie — Career & Corporate Life pacing (n=3, one creator)",
    "aliases": [
      "career-corporate-life pacing n=3",
      "corporate natalie pacing n=3"
    ],
    "entryType": "editing_method",
    "category": "Distilled Editing Patterns (Gemini-measured)",
    "sourceHandle": "Corporate Natalie",
    "sourcePostId": "vp6GQXPpQyI, NRI4OsU9g7s, dUwq6TmD8LY",
    "sourceLabel": "Corporate Natalie — Career & Corporate Life — https://www.youtube.com/watch?v=vp6GQXPpQyI (30s, short-form <5min, model gemini-3-flash-preview, 5.1s avg shot, 11.6 cuts/min, slow, off-beat); Corporate Natalie — Career & Corporate Life — https://www.youtube.com/watch?v=NRI4OsU9g7s (18s, short-form <5min, model gemini-3-flash-preview, 2.1s avg shot, 24.7 cuts/min, medium, off-beat); Corporate Natalie — Career & Corporate Life — https://www.youtube.com/watch?v=dUwq6TmD8LY (35s, short-form <5min, model gemini-3.8-flash, 3.94s avg shot, 13.5 cuts/min, medium, off-beat)",
    "sourceUrl": "https://www.youtube.com/watch?v=vp6GQXPpQyI",
    "licence": "licence unknown",
    "whereItComesFrom": "Gemini video analysis of 3 YouTube videos by Corporate Natalie (career-corporate-life) on 8-9 Dec 2026; profiles in knowledge-base/youtube/career-corporate-life/. n=3 videos, all by one creator (Corporate Natalie) — a creator pattern, NOT a career-corporate-life niche-wide rule; do not generalise to other creators. All source URLs: https://www.youtube.com/watch?v=vp6GQXPpQyI, https://www.youtube.com/watch?v=NRI4OsU9g7s, https://www.youtube.com/watch?v=dUwq6TmD8LY",
    "whatItDoes": "Measured across 3 videos by Corporate Natalie: median 3.94s average shot (range 2.1-5.1s; mean 3.71s is outlier-sensitive at n=3, prefer median+range), median 13.5 cuts/min (range 11.6-24.7). Pacing labels: {'medium': 2, 'slow': 1}. Music sync: {'off-beat': 3}. Transitions: hard cut (3/3). Caption-less (empty captionStyle) in 0/3. All sources short-form <5min.",
    "whenToUseIt": "Use only as a Corporate Natalie-style starting point for Career & Corporate Life reels, checked against the per-video profiles; wide range at n=3 means format/length drives pacing more than niche. n=3 videos, all by one creator (Corporate Natalie) — a creator pattern, NOT a career-corporate-life niche-wide rule; do not generalise to other creators.",
    "keywords": [
      "distilled",
      "gemini-measured",
      "n=3",
      "one creator",
      "career-corporate-life",
      "pacing"
    ],
    "patternRules": [
      "Median 3.94s avg shot, range 2.1-5.1s; median 13.5 cuts/min, range 11.6-24.7 (n=3, Corporate Natalie)",
      "n=3 videos, all by one creator (Corporate Natalie) — a creator pattern, NOT a career-corporate-life niche-wide rule; do not generalise to other creators",
      "Transitions measured: hard cut (3/3); music sync {'off-beat': 3}; pacing labels {'medium': 2, 'slow': 1} (n=3)",
      "Caption-less in 0/3 as measured. All sources short-form <5min.",
      "Source: 3 videos by Corporate Natalie analysed 8-9 Dec 2026, models gemini-3-flash-preview, gemini-3.8-flash; licence unknown"
    ],
    "searchKeywords": "career-corporate-life"
  },
  {
    "id": "kb-distilled-niche-cars-automotive-n3",
    "name": "Distilled: Supercar Blondie — Cars & Automotive pacing (n=3, one creator)",
    "aliases": [
      "cars-automotive pacing n=3",
      "supercar blondie pacing n=3"
    ],
    "entryType": "editing_method",
    "category": "Distilled Editing Patterns (Gemini-measured)",
    "sourceHandle": "Supercar Blondie",
    "sourcePostId": "6mdwWB9shMM, O-vccak2uzQ, fZgEzDiR2qE",
    "sourceLabel": "Supercar Blondie — Cars & Automotive — https://www.youtube.com/watch?v=6mdwWB9shMM (836s, long-form >=5min, model gemini-3-flash-preview, 5.9s avg shot, 10.1 cuts/min, medium, on-beat); Supercar Blondie — Cars & Automotive — https://www.youtube.com/watch?v=O-vccak2uzQ (24s, short-form <5min, model gemini-3-flash-preview, 7.67s avg shot, 5.22 cuts/min, slow, off-beat); Supercar Blondie — Cars & Automotive — https://www.youtube.com/watch?v=fZgEzDiR2qE (32s, short-form <5min, model gemini-3-flash-preview, 3.8s avg shot, 13.5 cuts/min, medium, off-beat)",
    "sourceUrl": "https://www.youtube.com/watch?v=6mdwWB9shMM",
    "licence": "licence unknown",
    "whereItComesFrom": "Gemini video analysis of 3 YouTube videos by Supercar Blondie (cars-automotive) on 8-9 Dec 2026; profiles in knowledge-base/youtube/cars-automotive/. n=3 videos, all by one creator (Supercar Blondie) — a creator pattern, NOT a cars-automotive niche-wide rule; do not generalise to other creators. All source URLs: https://www.youtube.com/watch?v=6mdwWB9shMM, https://www.youtube.com/watch?v=O-vccak2uzQ, https://www.youtube.com/watch?v=fZgEzDiR2qE",
    "whatItDoes": "Measured across 3 videos by Supercar Blondie: median 5.9s average shot (range 3.8-7.67s; mean 5.79s is outlier-sensitive at n=3, prefer median+range), median 10.1 cuts/min (range 5.22-13.5). Pacing labels: {'medium': 2, 'slow': 1}. Music sync: {'off-beat': 2, 'on-beat': 1}. Transitions: hard cut (3/3), light leak (1/3), digital slide (1/3). Caption-less (empty captionStyle) in 1/3. Long-form source(s) >=5min: 6mdwWB9shMM; that pacing reflects long-form editing, not reel pacing.",
    "whenToUseIt": "Use only as a Supercar Blondie-style starting point for Cars & Automotive reels, checked against the per-video profiles; wide range at n=3 means format/length drives pacing more than niche. n=3 videos, all by one creator (Supercar Blondie) — a creator pattern, NOT a cars-automotive niche-wide rule; do not generalise to other creators.",
    "keywords": [
      "distilled",
      "gemini-measured",
      "n=3",
      "one creator",
      "cars-automotive",
      "pacing"
    ],
    "patternRules": [
      "Median 5.9s avg shot, range 3.8-7.67s; median 10.1 cuts/min, range 5.22-13.5 (n=3, Supercar Blondie)",
      "n=3 videos, all by one creator (Supercar Blondie) — a creator pattern, NOT a cars-automotive niche-wide rule; do not generalise to other creators",
      "Transitions measured: hard cut (3/3), light leak (1/3), digital slide (1/3); music sync {'off-beat': 2, 'on-beat': 1}; pacing labels {'medium': 2, 'slow': 1} (n=3)",
      "Caption-less in 1/3 as measured. Long-form source(s) >=5min: 6mdwWB9shMM; that pacing reflects long-form editing, not reel pacing.",
      "Source: 3 videos by Supercar Blondie analysed 8-9 Dec 2026, models gemini-3-flash-preview; licence unknown"
    ],
    "searchKeywords": "cars-automotive"
  },
  {
    "id": "kb-distilled-niche-education-learning-n3",
    "name": "Distilled: Ali Abdaal — Education & Learning pacing (n=3, one creator)",
    "aliases": [
      "education-learning pacing n=3",
      "ali abdaal pacing n=3"
    ],
    "entryType": "editing_method",
    "category": "Distilled Editing Patterns (Gemini-measured)",
    "sourceHandle": "Ali Abdaal",
    "sourcePostId": "76yqErAib5g, WXnioZZVXtA, eUYtuFidDy8",
    "sourceLabel": "Ali Abdaal — Education & Learning — https://www.youtube.com/watch?v=76yqErAib5g (1330s, long-form >=5min, model gemini-3-flash-preview, 2.5s avg shot, 24 cuts/min, medium, off-beat); Ali Abdaal — Education & Learning — https://www.youtube.com/watch?v=WXnioZZVXtA (28s, short-form <5min, model gemini-3-flash-preview, 4.7s avg shot, 12.8 cuts/min, slow, on-beat); Ali Abdaal — Education & Learning — https://www.youtube.com/watch?v=eUYtuFidDy8 (36s, short-form <5min, model gemini-3-flash-preview, 2.4s avg shot, 23.3 cuts/min, medium, off-beat)",
    "sourceUrl": "https://www.youtube.com/watch?v=76yqErAib5g",
    "licence": "licence unknown",
    "whereItComesFrom": "Gemini video analysis of 3 YouTube videos by Ali Abdaal (education-learning) on 8-9 Dec 2026; profiles in knowledge-base/youtube/education-learning/. n=3 videos, all by one creator (Ali Abdaal) — a creator pattern, NOT a education-learning niche-wide rule; do not generalise to other creators. All source URLs: https://www.youtube.com/watch?v=76yqErAib5g, https://www.youtube.com/watch?v=WXnioZZVXtA, https://www.youtube.com/watch?v=eUYtuFidDy8",
    "whatItDoes": "Measured across 3 videos by Ali Abdaal: median 2.5s average shot (range 2.4-4.7s; mean 3.2s is outlier-sensitive at n=3, prefer median+range), median 23.3 cuts/min (range 12.8-24). Pacing labels: {'medium': 2, 'slow': 1}. Music sync: {'off-beat': 2, 'on-beat': 1}. Transitions: hard cut (3/3), zoom punch-in (1/3), overlap transition (1/3), overlay (1/3), punch-in (1/3), zoom cut (1/3). Caption-less (empty captionStyle) in 0/3. Long-form source(s) >=5min: 76yqErAib5g; that pacing reflects long-form editing, not reel pacing.",
    "whenToUseIt": "Use only as a Ali Abdaal-style starting point for Education & Learning reels, checked against the per-video profiles; wide range at n=3 means format/length drives pacing more than niche. n=3 videos, all by one creator (Ali Abdaal) — a creator pattern, NOT a education-learning niche-wide rule; do not generalise to other creators.",
    "keywords": [
      "distilled",
      "gemini-measured",
      "n=3",
      "one creator",
      "education-learning",
      "pacing"
    ],
    "patternRules": [
      "Median 2.5s avg shot, range 2.4-4.7s; median 23.3 cuts/min, range 12.8-24 (n=3, Ali Abdaal)",
      "n=3 videos, all by one creator (Ali Abdaal) — a creator pattern, NOT a education-learning niche-wide rule; do not generalise to other creators",
      "Transitions measured: hard cut (3/3), zoom punch-in (1/3), overlap transition (1/3), overlay (1/3), punch-in (1/3), zoom cut (1/3); music sync {'off-beat': 2, 'on-beat': 1}; pacing labels {'medium': 2, 'slow': 1} (n=3)",
      "Caption-less in 0/3 as measured. Long-form source(s) >=5min: 76yqErAib5g; that pacing reflects long-form editing, not reel pacing.",
      "Source: 3 videos by Ali Abdaal analysed 8-9 Dec 2026, models gemini-3-flash-preview; licence unknown"
    ],
    "searchKeywords": "education-learning"
  },
  {
    "id": "kb-distilled-niche-fashion-styling-n3",
    "name": "Distilled: Chiara Ferragni — Fashion & Styling pacing (n=3, one creator)",
    "aliases": [
      "fashion-styling pacing n=3",
      "chiara ferragni pacing n=3"
    ],
    "entryType": "editing_method",
    "category": "Distilled Editing Patterns (Gemini-measured)",
    "sourceHandle": "Chiara Ferragni",
    "sourcePostId": "KXbQ6CGG-hw, HQUTcgbICpM, jFkbmxgqvak",
    "sourceLabel": "Chiara Ferragni — Fashion & Styling — https://www.youtube.com/watch?v=KXbQ6CGG-hw (233s, short-form <5min, model gemini-3-flash-preview, 4.7s avg shot, 12.8 cuts/min, medium, on-beat); Chiara Ferragni — Fashion & Styling — https://www.youtube.com/watch?v=HQUTcgbICpM (17s, short-form <5min, model gemini-3-flash-preview, 7.8s avg shot, 3.85 cuts/min, slow, off-beat); Chiara Ferragni — Fashion & Styling — https://www.youtube.com/watch?v=jFkbmxgqvak (39s, short-form <5min, model gemini-3-flash-preview, 2.6s avg shot, 23.1 cuts/min, medium, on-beat)",
    "sourceUrl": "https://www.youtube.com/watch?v=KXbQ6CGG-hw",
    "licence": "licence unknown",
    "whereItComesFrom": "Gemini video analysis of 3 YouTube videos by Chiara Ferragni (fashion-styling) on 8-9 Dec 2026; profiles in knowledge-base/youtube/fashion-styling/. n=3 videos, all by one creator (Chiara Ferragni) — a creator pattern, NOT a fashion-styling niche-wide rule; do not generalise to other creators. All source URLs: https://www.youtube.com/watch?v=KXbQ6CGG-hw, https://www.youtube.com/watch?v=HQUTcgbICpM, https://www.youtube.com/watch?v=jFkbmxgqvak",
    "whatItDoes": "Measured across 3 videos by Chiara Ferragni: median 4.7s average shot (range 2.6-7.8s; mean 5.03s is outlier-sensitive at n=3, prefer median+range), median 12.8 cuts/min (range 3.85-23.1). Pacing labels: {'medium': 2, 'slow': 1}. Music sync: {'on-beat': 2, 'off-beat': 1}. Transitions: hard cut (3/3), white flash (1/3), whip pan (1/3). Caption-less (empty captionStyle) in 0/3. All sources short-form <5min.",
    "whenToUseIt": "Use only as a Chiara Ferragni-style starting point for Fashion & Styling reels, checked against the per-video profiles; wide range at n=3 means format/length drives pacing more than niche. n=3 videos, all by one creator (Chiara Ferragni) — a creator pattern, NOT a fashion-styling niche-wide rule; do not generalise to other creators.",
    "keywords": [
      "distilled",
      "gemini-measured",
      "n=3",
      "one creator",
      "fashion-styling",
      "pacing"
    ],
    "patternRules": [
      "Median 4.7s avg shot, range 2.6-7.8s; median 12.8 cuts/min, range 3.85-23.1 (n=3, Chiara Ferragni)",
      "n=3 videos, all by one creator (Chiara Ferragni) — a creator pattern, NOT a fashion-styling niche-wide rule; do not generalise to other creators",
      "Transitions measured: hard cut (3/3), white flash (1/3), whip pan (1/3); music sync {'on-beat': 2, 'off-beat': 1}; pacing labels {'medium': 2, 'slow': 1} (n=3)",
      "Caption-less in 0/3 as measured. All sources short-form <5min.",
      "Source: 3 videos by Chiara Ferragni analysed 8-9 Dec 2026, models gemini-3-flash-preview; licence unknown"
    ],
    "searchKeywords": "fashion-styling"
  },
  {
    "id": "kb-distilled-niche-food-quick-recipes-n3",
    "name": "Distilled: Nick DiGiovanni — Food & Quick Recipes pacing (n=3, one creator)",
    "aliases": [
      "food-quick-recipes pacing n=3",
      "nick digiovanni pacing n=3"
    ],
    "entryType": "editing_method",
    "category": "Distilled Editing Patterns (Gemini-measured)",
    "sourceHandle": "Nick DiGiovanni",
    "sourcePostId": "wfTISOEGVqQ, 8nlWfe0Ja7k, mJEv9rk5Uqw",
    "sourceLabel": "Nick DiGiovanni — Food & Quick Recipes — https://www.youtube.com/watch?v=wfTISOEGVqQ (29s, short-form <5min, model gemini-3-flash-preview, 1.2s avg shot, 50 cuts/min, fast, on-beat); Nick DiGiovanni — Food & Quick Recipes — https://www.youtube.com/watch?v=8nlWfe0Ja7k (27s, short-form <5min, model gemini-3-flash-preview, 1s avg shot, 60 cuts/min, fast, on-beat); Nick DiGiovanni — Food & Quick Recipes — https://www.youtube.com/watch?v=mJEv9rk5Uqw (37s, short-form <5min, model gemini-3-flash-preview, 1.4s avg shot, 42.2 cuts/min, fast, on-beat)",
    "sourceUrl": "https://www.youtube.com/watch?v=wfTISOEGVqQ",
    "licence": "licence unknown",
    "whereItComesFrom": "Gemini video analysis of 3 YouTube videos by Nick DiGiovanni (food-quick-recipes) on 8-9 Dec 2026; profiles in knowledge-base/youtube/food-quick-recipes/. n=3 videos, all by one creator (Nick DiGiovanni) — a creator pattern, NOT a food-quick-recipes niche-wide rule; do not generalise to other creators. All source URLs: https://www.youtube.com/watch?v=wfTISOEGVqQ, https://www.youtube.com/watch?v=8nlWfe0Ja7k, https://www.youtube.com/watch?v=mJEv9rk5Uqw",
    "whatItDoes": "Measured across 3 videos by Nick DiGiovanni: median 1.2s average shot (range 1-1.4s; mean 1.2s is outlier-sensitive at n=3, prefer median+range), median 50 cuts/min (range 42.2-60). Pacing labels: {'fast': 3}. Music sync: {'on-beat': 3}. Transitions: hard cut (3/3), zoom punch-in (1/3), zoom cut (1/3). Caption-less (empty captionStyle) in 1/3. All sources short-form <5min.",
    "whenToUseIt": "Use only as a Nick DiGiovanni-style starting point for Food & Quick Recipes reels, checked against the per-video profiles; wide range at n=3 means format/length drives pacing more than niche. n=3 videos, all by one creator (Nick DiGiovanni) — a creator pattern, NOT a food-quick-recipes niche-wide rule; do not generalise to other creators.",
    "keywords": [
      "distilled",
      "gemini-measured",
      "n=3",
      "one creator",
      "food-quick-recipes",
      "pacing"
    ],
    "patternRules": [
      "Median 1.2s avg shot, range 1-1.4s; median 50 cuts/min, range 42.2-60 (n=3, Nick DiGiovanni)",
      "n=3 videos, all by one creator (Nick DiGiovanni) — a creator pattern, NOT a food-quick-recipes niche-wide rule; do not generalise to other creators",
      "Transitions measured: hard cut (3/3), zoom punch-in (1/3), zoom cut (1/3); music sync {'on-beat': 3}; pacing labels {'fast': 3} (n=3)",
      "Caption-less in 1/3 as measured. All sources short-form <5min.",
      "Source: 3 videos by Nick DiGiovanni analysed 8-9 Dec 2026, models gemini-3-flash-preview; licence unknown"
    ],
    "searchKeywords": "food-quick-recipes"
  },
  {
    "id": "kb-distilled-niche-gaming-n3",
    "name": "Distilled: IShowSpeed — Gaming pacing (n=3, one creator)",
    "aliases": [
      "gaming pacing n=3",
      "ishowspeed pacing n=3"
    ],
    "entryType": "editing_method",
    "category": "Distilled Editing Patterns (Gemini-measured)",
    "sourceHandle": "IShowSpeed",
    "sourcePostId": "uz4kL66Iwa0, 1wzzrOvl_Jg, kVk_Nwca6Wk",
    "sourceLabel": "IShowSpeed — Gaming — https://www.youtube.com/watch?v=uz4kL66Iwa0 (31s, short-form <5min, model gemini-3-flash-preview, 6.4s avg shot, 7.5 cuts/min, slow, off-beat); IShowSpeed — Gaming — https://www.youtube.com/watch?v=1wzzrOvl_Jg (29s, short-form <5min, model gemini-3-flash-preview, 2.1s avg shot, 27.2 cuts/min, medium, off-beat); IShowSpeed — Gaming — https://www.youtube.com/watch?v=kVk_Nwca6Wk (34s, short-form <5min, model gemini-3-flash-preview, 3s avg shot, 18.2 cuts/min, medium, off-beat)",
    "sourceUrl": "https://www.youtube.com/watch?v=uz4kL66Iwa0",
    "licence": "licence unknown",
    "whereItComesFrom": "Gemini video analysis of 3 YouTube videos by IShowSpeed (gaming) on 8-9 Dec 2026; profiles in knowledge-base/youtube/gaming/. n=3 videos, all by one creator (IShowSpeed) — a creator pattern, NOT a gaming niche-wide rule; do not generalise to other creators. All source URLs: https://www.youtube.com/watch?v=uz4kL66Iwa0, https://www.youtube.com/watch?v=1wzzrOvl_Jg, https://www.youtube.com/watch?v=kVk_Nwca6Wk",
    "whatItDoes": "Measured across 3 videos by IShowSpeed: median 3s average shot (range 2.1-6.4s; mean 3.83s is outlier-sensitive at n=3, prefer median+range), median 18.2 cuts/min (range 7.5-27.2). Pacing labels: {'medium': 2, 'slow': 1}. Music sync: {'off-beat': 3}. Transitions: hard cut (3/3). Caption-less (empty captionStyle) in 2/3. All sources short-form <5min.",
    "whenToUseIt": "Use only as a IShowSpeed-style starting point for Gaming reels, checked against the per-video profiles; wide range at n=3 means format/length drives pacing more than niche. n=3 videos, all by one creator (IShowSpeed) — a creator pattern, NOT a gaming niche-wide rule; do not generalise to other creators.",
    "keywords": [
      "distilled",
      "gemini-measured",
      "n=3",
      "one creator",
      "gaming",
      "pacing"
    ],
    "patternRules": [
      "Median 3s avg shot, range 2.1-6.4s; median 18.2 cuts/min, range 7.5-27.2 (n=3, IShowSpeed)",
      "n=3 videos, all by one creator (IShowSpeed) — a creator pattern, NOT a gaming niche-wide rule; do not generalise to other creators",
      "Transitions measured: hard cut (3/3); music sync {'off-beat': 3}; pacing labels {'medium': 2, 'slow': 1} (n=3)",
      "Caption-less in 2/3 as measured. All sources short-form <5min.",
      "Source: 3 videos by IShowSpeed analysed 8-9 Dec 2026, models gemini-3-flash-preview; licence unknown"
    ],
    "searchKeywords": "gaming"
  },
  {
    "id": "kb-distilled-niche-science-fun-facts-n3",
    "name": "Distilled: Mark Rober — Science & Fun Facts pacing (n=3, one creator)",
    "aliases": [
      "science-fun-facts pacing n=3",
      "mark rober pacing n=3"
    ],
    "entryType": "editing_method",
    "category": "Distilled Editing Patterns (Gemini-measured)",
    "sourceHandle": "Mark Rober",
    "sourcePostId": "xoxhDk-hwuo, JqVtNEQJQaY, AzNj9WTq_aY",
    "sourceLabel": "Mark Rober — Science & Fun Facts — https://www.youtube.com/watch?v=xoxhDk-hwuo (490s, long-form >=5min, model gemini-3-flash-preview, 2.5s avg shot, 24 cuts/min, medium, on-beat); Mark Rober — Science & Fun Facts — https://www.youtube.com/watch?v=JqVtNEQJQaY (31s, short-form <5min, model gemini-3-flash-preview, 1.25s avg shot, 48 cuts/min, fast, on-beat); Mark Rober — Science & Fun Facts — https://www.youtube.com/watch?v=AzNj9WTq_aY (40s, short-form <5min, model gemini-3-flash-preview, 1.2s avg shot, 50 cuts/min, fast, on-beat)",
    "sourceUrl": "https://www.youtube.com/watch?v=xoxhDk-hwuo",
    "licence": "licence unknown",
    "whereItComesFrom": "Gemini video analysis of 3 YouTube videos by Mark Rober (science-fun-facts) on 8-9 Dec 2026; profiles in knowledge-base/youtube/science-fun-facts/. n=3 videos, all by one creator (Mark Rober) — a creator pattern, NOT a science-fun-facts niche-wide rule; do not generalise to other creators. All source URLs: https://www.youtube.com/watch?v=xoxhDk-hwuo, https://www.youtube.com/watch?v=JqVtNEQJQaY, https://www.youtube.com/watch?v=AzNj9WTq_aY",
    "whatItDoes": "Measured across 3 videos by Mark Rober: median 1.25s average shot (range 1.2-2.5s; mean 1.65s is outlier-sensitive at n=3, prefer median+range), median 48 cuts/min (range 24-50). Pacing labels: {'fast': 2, 'medium': 1}. Music sync: {'on-beat': 3}. Transitions: hard cut (3/3), zoom cut (2/3), rewind glitch (1/3), split-screen (1/3), fades (1/3). Caption-less (empty captionStyle) in 1/3. Long-form source(s) >=5min: xoxhDk-hwuo; that pacing reflects long-form editing, not reel pacing.",
    "whenToUseIt": "Use only as a Mark Rober-style starting point for Science & Fun Facts reels, checked against the per-video profiles; wide range at n=3 means format/length drives pacing more than niche. n=3 videos, all by one creator (Mark Rober) — a creator pattern, NOT a science-fun-facts niche-wide rule; do not generalise to other creators.",
    "keywords": [
      "distilled",
      "gemini-measured",
      "n=3",
      "one creator",
      "science-fun-facts",
      "pacing"
    ],
    "patternRules": [
      "Median 1.25s avg shot, range 1.2-2.5s; median 48 cuts/min, range 24-50 (n=3, Mark Rober)",
      "n=3 videos, all by one creator (Mark Rober) — a creator pattern, NOT a science-fun-facts niche-wide rule; do not generalise to other creators",
      "Transitions measured: hard cut (3/3), zoom cut (2/3), rewind glitch (1/3), split-screen (1/3), fades (1/3); music sync {'on-beat': 3}; pacing labels {'fast': 2, 'medium': 1} (n=3)",
      "Caption-less in 1/3 as measured. Long-form source(s) >=5min: xoxhDk-hwuo; that pacing reflects long-form editing, not reel pacing.",
      "Source: 3 videos by Mark Rober analysed 8-9 Dec 2026, models gemini-3-flash-preview; licence unknown"
    ],
    "searchKeywords": "science-fun-facts"
  }
];
