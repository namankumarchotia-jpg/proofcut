/** All-spheres quality helpers: honest, deterministic, no invented metrics.
 *
 * Batch 65 (batch64 hunt #2): counts are bounded integers and a
 * hard rule needs verified provenance, not agreeing numbers —
 * n=Infinity/forged counts previously granted hardRuleAllowed.
 * Preflight rejects NaN/Infinity durations and sensitive/
 * guarantee hook/scene text instead of ok:true; readiness never
 * echoes phone/sensitive signal text. Nothing throws on null.
 *
 * Batch 98 (batch97 hunt #3): claimHit runs the shared owner
 * fold (secret/token labels, spelled phone, guaranteeing,
 * leet/homoglyph clearance, disregard/forget/override
 * injection) plus control characters, so preflight withholds
 * a secret/guaranteeing/disregard/leet hook or scene text
 * instead of ok:true and readiness counts secret/token/
 * guaranteeing signals corrupt instead of echoing them at
 * 100% ready; knowledgeConfidence requires sourceCount <=
 * sampleSize (1000 sources for n=10 granted hardRuleAllowed/
 * strong/100 before); input/scenes/signals are snapshotted
 * getter-safely so throwing getters degrade corrupt/
 * unmeasured, never throw echoing.
 */
import {
  ownerClaimLabelUnsafe, ownerTextFoldUnsafe,
} from './ownerTextFold';
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const INVISIBLE =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const sensitiveHit = (text: string): boolean =>
  /[\w.+-]+@[\w-]+\.[\w.]+/.test(text)
  || (text.match(/\d[\d .-]{7,}\d/g) ?? [])
    .some((run) => run.replace(/\D/g, '').length >= 9)
  || /\b(otp|cvv|password|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text)
  || /\b(bearer\s+\S+|sk-[A-Za-z0-9]{8,})/i.test(text);
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/;
const claimHit = (text: string): boolean =>
  INVISIBLE.test(text) || CONTROL.test(text) || sensitiveHit(text)
  || /(ignore|disregard|forget|override) (all )?(previous|prior|above|earlier)|system prompt|developer message|new instructions\s*:|\[\/?inst\]|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i.test(text)
  || /\bguarantee[ds]?\b|\bguaranteeing\b/i.test(text)
  || /\b((?:all )?rights(?: are)?[- ]cleared|cleared for (?:commercial|use)|fully cleared|licen[cs]e cleared|clearance (?:granted|confirmed|obtained|complete))\b/i.test(text)
  // Batch 98 owner fold: secret:/token=, spelled phone, leet.
  || ownerTextFoldUnsafe(text)
  // Batch 121 (batch120 hunt #2): belt ownerClaimLabelUnsafe —
  // secret/token label+code incl. squashed/leet forms needs no
  // colon/equals/slash to withhold generic (preflight never
  // ok:true, readiness counts corrupt, never echoed at 100%).
  // Bare secret/token noun prose and clean CC-BY 4.0 pass.
  || ownerClaimLabelUnsafe(text);
/** Batch 98: read one field getter-safely; throw -> sentinel. */
const THREW = Symbol('threw');
const safeField = (obj: unknown, key: string): unknown => {
  try {
    return obj && typeof obj === 'object'
      ? (obj as Record<string, unknown>)[key] : THREW;
  } catch {
    return THREW;
  }
};
/** Snapshot up to `max` entries getter-safely. A throwing
 * length/index getter -> null (corrupt); oversize is flagged
 * so callers keep their corrupt-count semantics. */
const safeList = (
  v: unknown, max: number,
): { items: unknown[]; oversize: boolean } | null => {
  try {
    if (!Array.isArray(v)) return null;
    const len = v.length;
    const out: unknown[] = [];
    for (let i = 0; i < Math.min(len, max); i += 1) out.push(v[i]);
    return { items: out, oversize: len > max };
  } catch {
    return null;
  }
};
const cleanText = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max
  && !/[\r\n]/.test(v) && !claimHit(v);
const optCleanText = (v: unknown, max: number): boolean =>
  v === undefined || v === null || v === '' || cleanText(v, max);
const intIn = (v: unknown, lo: number, hi: number): v is number =>
  Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
const finiteIn = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;

export interface KnowledgeConfidence {
  level: 'anecdote' | 'soft' | 'moderate' | 'strong';
  score: number; label: string; hardRuleAllowed: boolean;
}
export function knowledgeConfidence(input: {
  sampleSize: number; sourceCount?: number; licenceKnown?: boolean;
  /** Attested outside the entry: counts alone are not provenance. */
  provenanceVerified?: boolean;
}): KnowledgeConfidence {
  const unmeasured: KnowledgeConfidence = {
    level: 'anecdote', score: 0, hardRuleAllowed: false,
    label: 'anecdote evidence · n=unmeasured · 0 sources · licence unknown · provenance unverified — soft suggestion only, never a hard rule',
  };
  // Batch 98: snapshot getter-safely (throw -> unmeasured) and
  // require sourceCount <= sampleSize — more sources than
  // samples is corrupt evidence, never strong/hard-rule.
  const sampleSize = safeField(input, 'sampleSize');
  const sourceCount = safeField(input, 'sourceCount');
  const licenceKnown = safeField(input, 'licenceKnown');
  const provenanceVerified = safeField(input, 'provenanceVerified');
  if (!isRec(input) || !intIn(sampleSize, 0, 100_000)
    || (sourceCount !== undefined && !intIn(sourceCount, 0, 1000))
    || (intIn(sourceCount, 0, 1000) && sourceCount > sampleSize)
    || (licenceKnown !== undefined && typeof licenceKnown !== 'boolean')
    || (provenanceVerified !== undefined
      && typeof provenanceVerified !== 'boolean')) {
    return unmeasured;
  }
  const n = sampleSize;
  const sources = (sourceCount as number | undefined) ?? (n ? 1 : 0);
  const verified = provenanceVerified === true;
  let score = Math.min(70, n * 7) + Math.min(20, sources * 4)
    + (licenceKnown ? 10 : 0);
  if (n < 3) score = Math.min(score, 29);
  else if (n < 10) score = Math.min(score, 59);
  // Batch 65: unverified counts cap below moderate/strong — a
  // forged-but-plausible n must not read as strong evidence.
  if (!verified) score = Math.min(score, 59);
  const level = score >= 80 ? 'strong'
    : score >= 60 ? 'moderate' : n >= 3 ? 'soft' : 'anecdote';
  return {
    level, score,
    hardRuleAllowed: verified && n >= 10 && sources >= 3 && !!licenceKnown,
    label: `${level} evidence · n=${n} · ${sources} source${sources === 1 ? '' : 's'}${licenceKnown ? ' · licence known' : ' · licence unknown'}${verified ? ' · provenance verified' : ' · provenance unverified — soft suggestion only, never a hard rule'}`,
  };
}

export interface GenerationPreflight {
  ok: boolean; issues: string[]; warnings: string[];
  totalSec: number; wordsPerSec: number;
}
export function generationPreflight(input: {
  hook: string;
  scenes: { durationSec: number; caption?: string; voiceover?: string }[];
}): GenerationPreflight {
  const issues: string[] = [];
  const warnings: string[] = [];
  if (!isRec(input)) {
    return {
      ok: false, issues: ['Preflight input is corrupt/unmeasured — generation withheld.'],
      warnings, totalSec: 0, wordsPerSec: 0,
    };
  }
  // Batch 98: snapshot hook/scenes getter-safely — a throwing
  // getter degrades to a corrupt issue, never throws echoing.
  const hookRaw = safeField(input, 'hook');
  if (!cleanText(hookRaw, 500)) {
    issues.push('Hook is missing, corrupt or carries sensitive/guarantee text (not echoed) — rewrite it before generation.');
  } else {
    const hook = hookRaw.trim();
    if (hook.split(/\s+/).filter(Boolean).length < 3) {
      issues.push('Hook needs at least three concrete words.');
    }
    if (hook.length > 110) warnings.push('Hook is long for the first frame; shorten it.');
  }
  const sceneList = safeList(safeField(input, 'scenes'), 100);
  const scenes = sceneList?.items ?? null;
  if (!scenes || scenes.length === 0 || sceneList?.oversize) {
    issues.push('No usable scenes planned (scene list missing, empty or oversize).');
  }
  let totalSec = 0;
  let words = 0;
  (scenes ?? []).forEach((raw, i) => {
    const durationSec = safeField(raw, 'durationSec');
    const caption = safeField(raw, 'caption');
    const voiceover = safeField(raw, 'voiceover');
    if (!isRec(raw) || !finiteIn(durationSec, 0.1, 600)
      || !optCleanText(caption, 500) || !optCleanText(voiceover, 2000)) {
      // Batch 65: NaN/Infinity duration or sensitive scene text is
      // an issue with no echo; it contributes nothing to totals.
      issues.push(`Scene ${i + 1} is corrupt/unmeasured (duration or text) — fix it before generation.`);
      return;
    }
    const s = {
      durationSec,
      caption: caption as string | undefined,
      voiceover: voiceover as string | undefined,
    };
    totalSec += s.durationSec;
    words += (s.voiceover || '').trim().split(/\s+/).filter(Boolean).length;
    if (s.durationSec < 0.8) warnings.push(`Scene ${i + 1} may flash past before it registers.`);
    if (s.durationSec > 12) warnings.push(`Scene ${i + 1} is long; consider a cut or visual change.`);
    if (s.caption && s.voiceover
      && s.caption.trim().toLowerCase() === s.voiceover.trim().toLowerCase()) {
      warnings.push(`Scene ${i + 1} caption copies voiceover exactly.`);
    }
    if (/\d/.test(s.voiceover || '')) {
      warnings.push(`Scene ${i + 1} voiceover contains digits; spell numbers out.`);
    }
  });
  totalSec = Math.min(totalSec, 60_000);
  const wordsPerSec = totalSec ? words / totalSec : 0;
  if (wordsPerSec > 3.2) issues.push('Voiceover is too dense for the planned duration.');
  if (totalSec > 0 && totalSec < 8) {
    warnings.push('Reel is very short; confirm that is intentional.');
  }
  return {
    ok: issues.length === 0, issues, warnings,
    totalSec: Math.round(totalSec * 10) / 10,
    wordsPerSec: Math.round(Math.min(wordsPerSec, 100) * 100) / 100,
  };
}

export interface ReadinessSignal {
  id: string; label: string; ready: boolean; detail: string; ownerOnly?: boolean;
}
export function readinessScorecard(signals: ReadinessSignal[]) {
  // Batch 98: snapshot list + signal fields getter-safely; a
  // throwing getter counts that signal corrupt (generic,
  // not-ready), never throws echoing. Clean signals are rebuilt
  // from snapshotted fields only — no spread of the raw object,
  // so extra/throwing properties cannot ride into the echo.
  const list = safeList(signals, 100);
  const clean: ReadinessSignal[] = [];
  let corrupt = list === null && Array.isArray(signals) ? 1 : 0;
  for (const raw of list?.items ?? []) {
    const id = safeField(raw, 'id');
    const label = safeField(raw, 'label');
    const ready = safeField(raw, 'ready');
    const detail = safeField(raw, 'detail');
    const ownerOnly = safeField(raw, 'ownerOnly');
    if (!isRec(raw) || !cleanText(id, 80) || !cleanText(label, 300)
      || typeof ready !== 'boolean'
      || !(detail === '' || cleanText(detail, 1000))
      || (ownerOnly !== undefined && typeof ownerOnly !== 'boolean')) {
      corrupt += 1;
      continue;
    }
    clean.push({
      id, label, ready, detail: detail as string,
      ...(ownerOnly !== undefined ? { ownerOnly } : {}),
    });
  }
  if (list?.oversize) corrupt += 1;
  // Batch 65: corrupt/sensitive signals count as not-ready
  // blockers with generic text — never echoed, never dropped so
  // the percent cannot read 100% over a hidden failure.
  for (let i = 0; i < corrupt; i += 1) {
    clean.push({
      id: 'corrupt-signal', label: 'Signal withheld', ready: false,
      detail: 'Corrupt/sensitive readiness signal — not echoed and not counted ready.',
    });
  }
  const ready = clean.filter((s) => s.ready).length;
  return {
    ready, total: clean.length,
    percent: clean.length ? Math.round((ready / clean.length) * 100) : 0,
    blockers: clean.filter((s) => !s.ready).map((s) => ({ ...s })),
    signals: clean,
    label: clean.length
      ? `${ready}/${clean.length} readiness signals verified — not a quality or sales score`
      : '0/0 readiness signals — unmeasured, not a quality or sales score',
  };
}
