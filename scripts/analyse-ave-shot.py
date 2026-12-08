#!/usr/bin/env python3
"""Reproducible AVE + SHOT annotation analysis for ProofCut Knowledge Book.

Inputs (annotation files only, no videos):
  AVE:  datasets/ave/ave_labels_download.bin  (JSON from official Drive link in
        https://github.com/dawitmureja/AVE README, downloaded 8 Dec 2026)
  SHOT: datasets/kuaishou_v2.txt (AutoShot repo annotation file)

Outputs JSON stats to stdout. No frame->second conversion for SHOT (no fps).
AVE start/end times are seconds in the annotation file itself.
"""
import json, math, statistics, collections, pathlib, sys

BASE = pathlib.Path(__file__).resolve().parent

def pct(sorted_vals, q):
    if not sorted_vals: return None
    i = (len(sorted_vals) - 1) * q
    lo, hi = math.floor(i), math.ceil(i)
    if lo == hi: return sorted_vals[int(i)]
    return sorted_vals[lo] * (hi - i) + sorted_vals[hi] * (i - lo)

def dist(vals):
    s = sorted(vals)
    return {
        "n": len(s), "mean": round(statistics.fmean(s), 4) if s else None,
        "median": round(statistics.median(s), 4) if s else None,
        "min": s[0] if s else None, "max": s[-1] if s else None,
        "p10": round(pct(s, .10), 4), "p25": round(pct(s, .25), 4),
        "p75": round(pct(s, .75), 4), "p90": round(pct(s, .90), 4),
        "p95": round(pct(s, .95), 4), "p99": round(pct(s, .99), 4),
        "stdev": round(statistics.pstdev(s), 4) if len(s) > 1 else None,
    }

def shares(counter, total):
    return {k: {"count": v, "pct": round(100 * v / total, 2)}
            for k, v in counter.most_common()}

# ---------------- AVE ----------------
ave_path = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else BASE / "ave" / "ave_labels_download.bin"
ave = json.loads(ave_path.read_text())
scenes = len(ave)
shots_per_scene, durations, scene_spans = [], [], []
fields = collections.Counter()
label_counts = collections.defaultdict(collections.Counter)
label_shots = collections.defaultdict(int)  # shots carrying >=1 value
size_order = ["extreme-wide", "wide", "medium-wide", "medium", "medium-close-up",
              "close-up", "extreme-close-up", "insert"]
transitions = collections.Counter()
same_size = diff_size = 0
first_size, last_size = collections.Counter(), collections.Counter()
scene_size_variety, scene_angle_variety = [], []
invalid_duration = 0
total_labels = 0
for scene_id, shots in ave.items():
    ordered = sorted(shots.values(),
                       key=lambda s: (s.get("start-time") or [0])[0])
    shots_per_scene.append(len(ordered))
    starts, ends = [], []
    sizes_seq = []
    angles = set()
    for sh in ordered:
        for k, v in sh.items():
            fields[k] += 1
            vals = v if isinstance(v, list) else [v]
            total_labels += len(vals)
            seen = set()
            for x in vals:
                label_counts[k][str(x)] += 1
                seen.add(str(x))
            if seen: label_shots[k] += 1
        st = (sh.get("start-time") or [None])[0]
        en = (sh.get("end-time") or [None])[0]
        if isinstance(st, (int, float)) and isinstance(en, (int, float)):
            if en > st:
                durations.append(en - st); starts.append(st); ends.append(en)
            else:
                invalid_duration += 1
        sz = (sh.get("shot-size") or [None])[0]
        sizes_seq.append(str(sz) if sz else None)
        for a in sh.get("shot-angle") or []: angles.add(str(a))
    if starts and ends:
        scene_spans.append(max(ends) - min(starts))
    known = [s for s in sizes_seq if s]
    if known:
        first_size[known[0]] += 1; last_size[known[-1]] += 1
        scene_size_variety.append(len(set(known)))
    scene_angle_variety.append(len(angles))
    for a, b in zip(known, known[1:]):
        transitions[f"{a} -> {b}"] += 1
        if a == b: same_size += 1
        else: diff_size += 1

total_shots = sum(shots_per_scene)
ave_out = {
    "scenes": scenes, "shots": total_shots, "total_label_values": total_labels,
    "invalid_duration_shots": invalid_duration,
    "shots_per_scene": dist(shots_per_scene),
    "shot_duration_sec": dist(durations),
    "scene_span_sec": dist(scene_spans),
    "cuts_per_minute_of_scene_span": round(
        60 * sum(max(0, n - 1) for n in shots_per_scene) / sum(scene_spans), 3),
    "fields_present_per_shot": {k: v for k, v in fields.most_common()},
    "label_shares_of_shots": {
        k: shares(label_counts[k], total_shots) for k in
        ["shot-size", "shot-angle", "shot-motion", "shot-type",
         "shot-location", "shot-subject", "sound-source", "num-people", "clip-type"]
        if k in label_counts},
    "first_shot_size": shares(first_size, sum(first_size.values())),
    "last_shot_size": shares(last_size, sum(last_size.values())),
    "size_variety_per_scene": dist(scene_size_variety),
    "angle_variety_per_scene": dist(scene_angle_variety),
    "adjacent_same_size": same_size, "adjacent_diff_size": diff_size,
    "adjacent_same_size_pct": round(100 * same_size / (same_size + diff_size), 2),
    "top_size_transitions": dict(transitions.most_common(15)),
    "duration_by_size_sec": {},
}
by_size = collections.defaultdict(list)
for shots in ave.values():
    for sh in shots.values():
        sz = (sh.get("shot-size") or [None])[0]
        st = (sh.get("start-time") or [None])[0]; en = (sh.get("end-time") or [None])[0]
        if sz and isinstance(st, (int, float)) and isinstance(en, (int, float)) and en > st:
            by_size[str(sz)].append(en - st)
for k, v in sorted(by_size.items(), key=lambda kv: -len(kv[1])):
    d = dist(v); ave_out["duration_by_size_sec"][k] = {
        "n": d["n"], "mean": d["mean"], "median": d["median"], "p90": d["p90"]}
# duration variability within scene (coefficient of variation)
cvs = []
for shots in ave.values():
    ds = []
    for sh in shots.values():
        st = (sh.get("start-time") or [None])[0]; en = (sh.get("end-time") or [None])[0]
        if isinstance(st, (int, float)) and isinstance(en, (int, float)) and en > st:
            ds.append(en - st)
    if len(ds) >= 5 and statistics.fmean(ds) > 0:
        cvs.append(statistics.pstdev(ds) / statistics.fmean(ds))
ave_out["within_scene_duration_cv"] = dist(cvs)
first_wide = first_wide_then_closer = with_close = with_wide = 0
for shots in ave.values():
    ordered = sorted(shots.values(), key=lambda s: (s.get("start-time") or [0])[0])
    sizes = [str((s.get("shot-size") or [None])[0]) for s in ordered
             if (s.get("shot-size") or [None])[0]]
    if "close-up" in sizes or "extreme-close-up" in sizes: with_close += 1
    if "wide" in sizes or "extreme-wide" in sizes: with_wide += 1
    if sizes and sizes[0] in ("wide", "extreme-wide"):
        first_wide += 1
        if len(sizes) > 1 and sizes[1] in ("medium", "close-up", "extreme-close-up"):
            first_wide_then_closer += 1
ave_out["first_shot_wide_or_extreme_wide_pct"] = round(100 * first_wide / scenes, 2)
ave_out["first_wide_then_closer_pct_of_those"] = round(
    100 * first_wide_then_closer / first_wide, 2)
ave_out["scenes_with_closeup_pct"] = round(100 * with_close / scenes, 2)
ave_out["scenes_with_wide_pct"] = round(100 * with_wide / scenes, 2)
ave_out["scenes_with_3plus_sizes_pct"] = round(
    100 * sum(1 for v in scene_size_variety if v >= 3) / scenes, 2)
# share of shots under thresholds
for t in (1, 2, 3, 5, 10):
    ave_out[f"shots_under_{t}s_pct"] = round(
        100 * sum(1 for d in durations if d < t) / len(durations), 2)

# ---------------- SHOT ----------------
# Same de-duplication / validity rules as SHOT_BASELINE.md.
shot_path = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else BASE / "kuaishou_v2.txt"
lines = shot_path.read_text(errors="replace").splitlines()
entries, unparseable = [], 0
current = None
for line in lines:
    parts = line.replace(",", " ").replace("[", " ").replace("]", " ").split()
    if not parts: continue
    if ".mp4" in parts[0]:
        total = None
        if len(parts) > 1:
            try: total = int(float(parts[1]))
            except ValueError: unparseable += 1
        current = [parts[0], total, []]
        entries.append(current)
    elif current is not None and len(parts) == 2:
        try: current[2].append((int(float(parts[0])), int(float(parts[1]))))
        except ValueError: unparseable += 1
    else:
        unparseable += 1
dedup, used = [], set()
for name, total, pairs in entries:
    if name in used: continue
    used.add(name); dedup.append((name, total, pairs))
boundaries_per, shot_frames, video_frames, widths = [], [], [], []
valid_videos = 0
for name, total, pairs in dedup:
    if total is not None:
        video_frames.append(total)
    boundaries_per.append(len(pairs))
    for a, b in pairs: widths.append(b - a)
    if total is not None:
        bounds = sorted({x for pr in pairs for x in pr})
        if all(0 <= x <= total for x in bounds) and all(b >= a for a, b in pairs):
            valid_videos += 1
            cuts = sorted({b for a, b in pairs if 0 < b < total})
            edges = [0] + cuts + [total]
            shot_frames += [edges[i + 1] - edges[i] for i in range(len(edges) - 1)]
shot_out = {
    "raw_entries": len(entries), "unique_videos": len(dedup),
    "unparseable_lines": unparseable,
    "videos_with_total_frames": len(video_frames),
    "valid_videos_for_shot_lengths": valid_videos,
    "boundaries_per_video": dist(boundaries_per),
    "shots_per_video": dist([b + 1 for b in boundaries_per]),
    "video_length_frames": dist(video_frames),
    "shot_length_frames": dist(shot_frames),
    "transition_width_frames": dist(widths),
    "transition_width_eq_1_pct": round(100 * sum(1 for w in widths if w == 1) / len(widths), 2),
    "transition_width_gt_1_pct": round(100 * sum(1 for w in widths if w > 1) / len(widths), 2),
    "shots_under_15_frames_pct": round(100 * sum(1 for s in shot_frames if s < 15) / len(shot_frames), 2),
    "shots_over_150_frames_pct": round(100 * sum(1 for s in shot_frames if s > 150) / len(shot_frames), 2),
    "zero_cut_videos_pct": round(100 * sum(1 for b in boundaries_per if b == 0) / len(boundaries_per), 2),
}
print(json.dumps({"AVE": ave_out, "SHOT": shot_out}, indent=1))
