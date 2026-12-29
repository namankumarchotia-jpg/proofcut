// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, it } from 'bun:test';
import { FAMILY_EXTENSIONS, sniffContent, sniffGateForUpload } from './contentSniff';
import {
  auditVisualEvidence,
  measureVisualEvidence,
  sanitizeVisualEvidence,
} from './visualEvidence';
import {
  buildUploadDigestRecord,
  sanitizeChunkDigests,
  sanitizeUploadDigestRecord,
} from './uploadDigestRecord';
import {
  batch29ApprovalBlockReason,
  batch29GateForRun,
  batch29HardBlockReason,
  strictExportQaChecks,
  wavHeaderBytesFromBase64,
  type Batch29RunShape,
} from './batch29Wiring';

const bytes = (...vals: number[]) => new Uint8Array(vals);
const asciiBytes = (s: string) => new Uint8Array([...s].map((c) => c.charCodeAt(0)));
function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
// Batch 96: head covers the 24-byte ftyp box plus the next box
// header (32 bytes) — a bare 16-byte ftyp head is unmeasured in
// agency now, so the structurally complete fixture carries both.
const ftyp = (brand: string) => concat(bytes(0, 0, 0, 24), asciiBytes('ftyp'), asciiBytes(brand), bytes(0, 0, 0, 0), asciiBytes('isomiso2'), bytes(0, 0, 0, 8), asciiBytes('free'));
// Structurally complete heads (batch51): signature-only fixtures
// (8-byte PNG, 4-byte JPEG/MP3, 16-byte WAV) now read unknown.
const pngHead = () => concat(
  bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a),
  bytes(0, 0, 0, 13), asciiBytes('IHDR'),
  bytes(0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0),
  bytes(0, 0, 0, 0),
);
const jpgHead = () => concat(bytes(0xff, 0xd8, 0xff, 0xe0, 0, 16), asciiBytes('JFIF\0'), bytes(1, 1, 0, 0, 1, 0, 1));
const wavHead = () => concat(
  asciiBytes('RIFF'), bytes(36, 0, 0, 0), asciiBytes('WAVEfmt '),
  bytes(16, 0, 0, 0, 1, 0, 1, 0),
);

describe('content sniff (magic bytes)', () => {
  it('recognises mp4/mov/webm/mp3/wav/png/jpg/pdf signatures', () => {
    expect(sniffContent(ftyp('isom')).family).toBe('mp4');
    expect(sniffContent(ftyp('qt  ')).family).toBe('mov');
    // Batch 39: EBML DocType element parsed, not substring-searched.
    const ebml = (docType: string) => concat(
      bytes(0x1a, 0x45, 0xdf, 0xa3, 0x80 | (7 + docType.length)),
      bytes(0x42, 0x86, 0x81, 0x01),
      bytes(0x42, 0x82, 0x80 | docType.length),
      asciiBytes(docType),
    );
    expect(sniffContent(ebml('webm')).family).toBe('webm');
    expect(sniffContent(ebml('matroska')).family).toBe('mkv');
    // Names floating in unrelated bytes / both names: unmeasured.
    expect(sniffContent(concat(bytes(0x1a, 0x45, 0xdf, 0xa3), asciiBytes('....webm'))).family).toBe('unknown');
    expect(sniffContent(concat(bytes(0x1a, 0x45, 0xdf, 0xa3), asciiBytes('....matroska .... webm'))).family).toBe('unknown');
    expect(sniffContent(concat(asciiBytes('ID3'), bytes(3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0))).family).toBe('mp3');
    expect(sniffContent(concat(bytes(0xff, 0xfb, 0x90, 0x00), bytes(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0))).family).toBe('mp3');
    expect(sniffContent(wavHead()).family).toBe('wav');
    expect(sniffContent(pngHead()).family).toBe('png');
    expect(sniffContent(jpgHead()).family).toBe('jpg');
    expect(sniffContent(asciiBytes('%PDF-1.7')).family).toBe('pdf');
    expect(sniffContent(ftyp('heic')).family).toBe('heic');
  });

  it('unknown/truncated heads read unmeasured, never a guess', () => {
    expect(sniffContent(bytes(1, 2)).family).toBe('unknown');
    expect(sniffContent(asciiBytes('hello world, plain text')).family).toBe('unknown');
    expect(sniffContent(new Uint8Array(0)).disclosure).toContain('unmeasured');
  });

  it('extension vs sniffed family mismatch blocks in every mode', () => {
    const pdfAsMp4 = sniffGateForUpload({ filename: 'clip.mp4', headBytes: asciiBytes('%PDF-1.7'), mode: 'personal' });
    expect(pdfAsMp4.allowed).toBe(false);
    expect(pdfAsMp4.blocks.join(' ')).toContain('mismatch');
    const exeAsMov = sniffGateForUpload({ filename: 'clip.mov', headBytes: bytes(0x4d, 0x5a, 0x90, 0x00), mode: 'personal' });
    expect(exeAsMov.allowed).toBe(false);
    const pngAsJpg = sniffGateForUpload({ filename: 'photo.jpg', headBytes: pngHead() });
    expect(pngAsJpg.allowed).toBe(false);
  });

  it('matching family passes; unknown warns personal, blocks agency', () => {
    expect(sniffGateForUpload({ filename: 'clip.mp4', headBytes: ftyp('isom') }).allowed).toBe(true);
    expect(sniffGateForUpload({ filename: 'clip.mov', headBytes: ftyp('isom') }).allowed).toBe(true);
    const unknown = asciiBytes('????????????????');
    const personal = sniffGateForUpload({ filename: 'clip.mp4', headBytes: unknown, mode: 'personal' });
    expect(personal.allowed).toBe(true);
    expect(personal.warns.join(' ')).toContain('unmeasured');
    const agency = sniffGateForUpload({ filename: 'clip.mp4', headBytes: unknown, mode: 'agency' });
    expect(agency.allowed).toBe(false);
    // No head bytes at all is unmeasured too, never a pass.
    expect(sniffGateForUpload({ filename: 'clip.mp4', mode: 'agency' }).allowed).toBe(false);
    expect(sniffGateForUpload({ filename: 'clip.mp4', mode: 'personal' }).warns.length).toBe(1);
  });
});

describe('content sniff batch51 owner fixes', () => {
  it('FAMILY_EXTENSIONS is frozen; a pushed extension cannot pass a renamed PDF', () => {
    expect(Object.isFrozen(FAMILY_EXTENSIONS)).toBe(true);
    expect(Object.isFrozen(FAMILY_EXTENSIONS.pdf)).toBe(true);
    expect(() => (FAMILY_EXTENSIONS.pdf as string[]).push('.mp4')).toThrow();
    expect(FAMILY_EXTENSIONS.pdf).toEqual(['.pdf']);
    const gate = sniffGateForUpload({
      filename: 'x.mp4', mode: 'agency', headBytes: asciiBytes('%PDF-1.7'),
    });
    expect(gate.allowed).toBe(false);
  });

  it('forged/truncated container signatures read unknown, never media', () => {
    const forgedFtyp = new Uint8Array([0, 0, 0, 0, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]);
    expect(sniffContent(forgedFtyp).family).toBe('unknown');
    expect(sniffGateForUpload({ filename: 'x.mp4', headBytes: forgedFtyp, mode: 'agency' }).allowed).toBe(false);
    // Box size too small to cover major+minor, and size-0 RIFF.
    expect(sniffContent(concat(bytes(0, 0, 0, 8), asciiBytes('ftypisom'), bytes(0, 0, 0, 0))).family).toBe('unknown');
    expect(sniffContent(concat(asciiBytes('RIFF'), bytes(0, 0, 0, 0), asciiBytes('WAVEfmt '), bytes(16, 0, 0, 0, 1, 0, 1, 0))).family).toBe('unknown');
    // Signature-only PNG/JPEG/MP3 heads are unmeasured.
    expect(sniffContent(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)).family).toBe('unknown');
    expect(sniffContent(bytes(0xff, 0xd8, 0xff, 0xe0)).family).toBe('unknown');
    expect(sniffContent(asciiBytes('ID3....')).family).toBe('unknown');
    // Structurally complete heads still pass.
    expect(sniffGateForUpload({ filename: 'clip.mp4', headBytes: ftyp('isom'), mode: 'agency' }).allowed).toBe(true);
    expect(sniffGateForUpload({ filename: 'a.wav', headBytes: wavHead(), mode: 'agency' }).allowed).toBe(true);
  });

  it('gate(null) blocks without throwing; filenames are never echoed', () => {
    const nullGate = sniffGateForUpload(null as never);
    expect(nullGate.allowed).toBe(false);
    const phone = '9876543210';
    for (const filename of [`call ${phone}.mp4`, `clip\n${phone}.mp4`, `clip.${phone}`]) {
      const gate = sniffGateForUpload({
        filename, mode: 'agency', headBytes: bytes(1, 2, 3, 4),
      });
      expect(gate.allowed).toBe(false);
      expect(gate.blocks.join(' ')).not.toContain(phone);
      expect(gate.disclosure).not.toContain(phone);
      expect(gate.disclosure).not.toContain('\n');
    }
  });
});

describe('visual evidence persistence', () => {
  const scenes = [
    { sceneNumber: 1, durationSec: 3, onScreenCaption: 'Hook', transitionIn: 'crossfade' },
    { sceneNumber: 2, durationSec: 3, onScreenCaption: 'Point', transitionIn: 'crossfade' },
  ];

  it('records raw measurements, names the unmeasured, no verdict stored', () => {
    const ev = measureVisualEvidence({
      source: 'ass_layout',
      method: 'ASS layout geometry',
      layoutRects: [{ label: 'caption', x: 60, y: 1400, w: 960, h: 120 }],
      captionBand: { alpha: 0.58 },
      typeBasePx: 64,
      scenes,
    });
    expect(ev.unmeasured).toEqual(['subjectBox', 'meanColour']);
    expect(ev.scenesFingerprint).toContain('scenes-2-');
    expect(JSON.stringify(ev)).not.toContain('verdict');
    const audit = auditVisualEvidence(ev, scenes);
    expect(audit.verdict).toBe('warn'); // partial: subject/colour unmeasured
    expect(audit.warns.join(' ')).toContain('partially unmeasured');
  });

  it('old runs (absent evidence) and stale evidence read unmeasured', () => {
    expect(auditVisualEvidence(null, scenes).verdict).toBe('unmeasured');
    expect(auditVisualEvidence(undefined, scenes).warns.join(' ')).toContain('not a pass');
    const ev = measureVisualEvidence({ layoutRects: [{ label: 'a', x: 0, y: 0, w: 10, h: 10 }], scenes });
    const changed = [{ ...scenes[0], onScreenCaption: 'Edited' }, scenes[1]];
    expect(auditVisualEvidence(ev, changed).verdict).toBe('unmeasured');
    expect(auditVisualEvidence(ev, changed).warns.join(' ')).toContain('stale');
  });

  it('sanitize degrades corrupt fields and drops unverifiable records', () => {
    const ev = measureVisualEvidence({ captionBand: { alpha: 0.5 }, scenes });
    const tampered = { ...ev, subjectBox: { x: 0, y: 0, w: -3, h: 0.5 }, meanColour: { r: 300, g: 0, b: 0 } };
    const clean = sanitizeVisualEvidence(tampered);
    expect(clean?.subjectBox).toBeNull();
    expect(clean?.meanColour).toBeNull();
    expect(clean?.unmeasured).toContain('subjectBox');
    expect(sanitizeVisualEvidence({ version: 'nope' })).toBeUndefined();
    expect(sanitizeVisualEvidence(null)).toBeUndefined();
    // Claimed source with no surviving measurement downgrades to none.
    const empty = sanitizeVisualEvidence({ ...ev, captionBand: { alpha: 7 } });
    expect(empty?.source).toBe('none');
    expect(empty?.unmeasured.length).toBe(5);
  });

  it('full clean evidence passes the recomputed audit', () => {
    const ev = measureVisualEvidence({
      subjectBox: { x: 0.3, y: 0.3, w: 0.4, h: 0.4 },
      // Batch 46 flip: scale declared, no longer guessed from <=1.
      meanColour: { r: 0.5, g: 0.5, b: 0.5, scale: '0-1' },
      typeBasePx: 64,
      layoutRects: [{ label: 'caption', x: 60, y: 1400, w: 960, h: 120 }],
      captionBand: { alpha: 0.72 },
      scenes,
    });
    expect(ev.unmeasured).toEqual([]);
    expect(auditVisualEvidence(ev, scenes).verdict).toBe('pass');
  });
});

describe('upload digest record', () => {
  const d = (c: string) => c.repeat(64);

  it('digestVerified only with every chunk + assembled whole file', () => {
    const full = buildUploadDigestRecord({
      uploadId: 'staged-1', filename: 'a.mp4', sizeBytes: 10, totalChunks: 2, chunkSize: 8,
      chunkSha256: [d('a'), d('b')], expectedWholeFileSha256: d('c'),
      assembledWholeFileSha256: d('c'), chunksReverified: true,
    });
    expect(full.digestVerified).toBe(true);
    const partial = buildUploadDigestRecord({
      uploadId: 'staged-1', filename: 'a.mp4', sizeBytes: 10, totalChunks: 2, chunkSize: 8,
      chunkSha256: [d('a'), null], assembledWholeFileSha256: d('c'), chunksReverified: true,
    });
    expect(partial.digestVerified).toBe(false);
    expect(partial.disclosure).toContain('partially measured');
    const old = buildUploadDigestRecord({
      uploadId: 'staged-1', filename: 'a.mp4', sizeBytes: 10, totalChunks: 2, chunkSize: 8,
      chunkSha256: [null, null], assembledWholeFileSha256: d('c'), chunksReverified: false,
    });
    expect(old.digestVerified).toBe(false);
    expect(old.disclosure).toContain('unmeasured');
    const mismatch = buildUploadDigestRecord({
      uploadId: 'staged-1', filename: 'a.mp4', sizeBytes: 10, totalChunks: 1, chunkSize: 8,
      chunkSha256: [d('a')], expectedWholeFileSha256: d('c'),
      assembledWholeFileSha256: d('e'), chunksReverified: true,
    });
    expect(mismatch.digestVerified).toBe(false);
  });

  it('sanitize degrades malformed digests and recomputes verified', () => {
    expect(sanitizeChunkDigests([d('A'), 'nope', 42], 3)).toEqual([d('a'), null, null]);
    expect(sanitizeChunkDigests(undefined, 2)).toEqual([null, null]);
    const rec = buildUploadDigestRecord({
      uploadId: 'staged-1', filename: 'a.mp4', sizeBytes: 8, totalChunks: 1, chunkSize: 8,
      chunkSha256: [d('a')], expectedWholeFileSha256: d('c'),
      assembledWholeFileSha256: d('c'), chunksReverified: true,
    });
    expect(rec.digestVerified).toBe(true);
    // Batch94 flip: a persisted record no longer self-certifies
    // on load — sanitize downgrades without out-of-band byte
    // evidence, and verifies only when the caller re-verified
    // the assembled bytes and supplies that digest.
    expect(sanitizeUploadDigestRecord(rec)?.digestVerified).toBe(false);
    expect(sanitizeUploadDigestRecord(rec, Date.now(), {
      chunksReverifiedAgainstBytes: true,
      assembledWholeFileSha256: d('c'),
    })?.digestVerified).toBe(true);
    // Batch41: no client-supplied whole-file digest = not verified,
    // even when every chunk digest is present (server hash matching
    // itself proves nothing about what the client sent).
    const noExpected = buildUploadDigestRecord({
      uploadId: 'staged-1', filename: 'a.mp4', sizeBytes: 8, totalChunks: 1, chunkSize: 8,
      chunkSha256: [d('a')], assembledWholeFileSha256: d('c'), chunksReverified: true,
    });
    expect(noExpected.digestVerified).toBe(false);
    // Stored true without the evidence does not survive sanitize.
    const forged = { ...rec, chunkSha256: [null] };
    expect(sanitizeUploadDigestRecord(forged)?.digestVerified).toBe(false);
    expect(sanitizeUploadDigestRecord({ version: 'x' })).toBeUndefined();
  });
});

function cleanRun(): Batch29RunShape {
  return {
    scenes: [
      { sceneNumber: 1, durationSec: 3, onScreenCaption: 'Hook', transitionIn: 'crossfade', visualSourceType: 'creator_owned', soundCue: 'whoosh' },
      { sceneNumber: 2, durationSec: 3, onScreenCaption: 'Point', transitionIn: 'crossfade', visualSourceType: 'licensed_stock', fallbackRung: 'candidate', visualAssetId: 'asset-1', soundCue: 'pop' },
    ],
    stockLicencePicks: [{
      sceneNumber: 2, assetId: 'asset-1', rung: 'candidate', visualSourceType: 'licensed_stock',
      licence: 'Pexels License', licenceUnknown: false, commercialAllowed: true,
      nonCommercial: false, noDerivatives: false, source: 'pexels', creatorCredit: null,
      sourcePageUrl: 'https://example.com/p', provenanceNote: 'recorded',
    }],
    musicTrack: { bpm: 120, volumeRatio: 0.08, beatTimestampsSec: [0, 0.5, 1, 1.5] },
    audioWavBase64: null,
  };
}

describe('batch29 gate for run', () => {
  it('clean run: no block, unmeasured sections warn disclosed', () => {
    const gate = batch29GateForRun(cleanRun(), { mode: 'agency' });
    expect(gate.blockedReasons).toEqual([]);
    expect(gate.hardBlockedReasons).toEqual([]);
    const warns = gate.warnings.join(' ');
    expect(warns).toContain('visual'); // no visual evidence persisted
    expect(warns).toContain('Strict export QA unmeasured');
    expect(warns).toContain('partially unmeasured'); // ffmpeg sections
    expect(batch29ApprovalBlockReason(cleanRun())).toBeNull();
  });

  it('corrupt timeline hard-blocks agency and personal', () => {
    const run = cleanRun();
    run.scenes = run.scenes!.map((s, i) => (i === 0 ? { ...s, durationSec: Number.NaN } : s));
    expect(batch29GateForRun(run, { mode: 'agency' }).blockedReasons.join(' ')).toContain('Timeline integrity');
    expect(batch29HardBlockReason(run)).toContain('hard block');
  });

  it('licence unknown blocks agency, warns personal; flag tamper hard-blocks', () => {
    const unknown = cleanRun();
    unknown.stockLicencePicks = unknown.stockLicencePicks!.map((p) => ({
      ...p, licence: 'licence unknown', licenceUnknown: true, commercialAllowed: false,
    }));
    expect(batch29GateForRun(unknown, { mode: 'agency' }).blockedReasons.join(' ')).toContain('licence unknown');
    const personal = batch29GateForRun(unknown, { mode: 'personal' });
    expect(personal.blockedReasons).toEqual([]);
    expect(personal.warnings.join(' ')).toContain('agency would block');
    expect(batch29HardBlockReason(unknown)).toBeNull();

    const tampered = cleanRun();
    tampered.stockLicencePicks = tampered.stockLicencePicks!.map((p) => ({
      ...p, licence: 'licence unknown', licenceUnknown: false, commercialAllowed: true,
    }));
    expect(batch29HardBlockReason(tampered)).toContain('flags disagree');
  });

  it('missing licence snapshot (old run) blocks agency, warns personal', () => {
    const run = cleanRun();
    run.stockLicencePicks = null;
    expect(batch29GateForRun(run, { mode: 'agency' }).blockedReasons.join(' ')).toContain('no stock licence snapshot');
    expect(batch29GateForRun(run, { mode: 'personal' }).blockedReasons).toEqual([]);
  });

  it('short seam scene blocks the ffmpeg plan (silent clamp refused)', () => {
    const run = cleanRun();
    run.scenes = run.scenes!.map((s, i) => (i === 1 ? { ...s, durationSec: 0.5 } : s));
    const gate = batch29GateForRun(run, { mode: 'agency' });
    expect(gate.hardBlockedReasons.join(' ')).toContain('FFmpeg filter plan');
  });

  it('corrupt sound counts / gains hard-block; missing cues block agency', () => {
    const run = cleanRun();
    run.musicTrack = { bpm: 9999, volumeRatio: 2 };
    expect(batch29HardBlockReason(run)).toContain('Beat/sound');
    const noCues = cleanRun();
    noCues.scenes = noCues.scenes!.map((s) => ({ ...s, soundCue: '' }));
    expect(batch29GateForRun(noCues, { mode: 'agency' }).blockedReasons.join(' ')).toContain('sound cues');
  });

  it('strict export QA: true peak blocks agency, corrupt size hard-blocks', () => {
    const run = cleanRun();
    run.lastExport = {
      // Batch 68: real preset id — unknown ids now refuse instead
      // of silently measuring against the vertical default.
      presetId: 'vertical_9_16', width: 1080, height: 1920, durationSec: 6,
      measuredLufs: -14, measuredTruePeakDb: 2.5, hasAudio: true, sizeBytes: 500000,
    };
    const gate = batch29GateForRun(run, { mode: 'agency' });
    expect(gate.blockedReasons.join(' ')).toContain('true peak');
    expect(batch29GateForRun(run, { mode: 'personal' }).blockedReasons).toEqual([]);
    run.lastExport = { ...run.lastExport, measuredTruePeakDb: -2, sizeBytes: -5 };
    expect(batch29HardBlockReason(run)).toContain('corrupt file size');
  });

  it('strictExportQaChecks seals fail/not_measured honestly', () => {
    const { qa, checks } = strictExportQaChecks({
      presetWidth: 1080, presetHeight: 1920, measuredWidth: 1080, measuredHeight: 1920,
      measuredDurationSec: 6, sceneTotalSec: 6, sceneCount: 2,
      measuredLufs: null, measuredTruePeakDb: null, hasAudio: true, sizeBytes: 1000,
    });
    expect(qa.verdict).toBe('warn');
    expect(checks.find((c) => c.id === 'strict-loudness')?.status).toBe('not_measured');
    expect(checks.find((c) => c.id === 'strict-dimensions')?.status).toBe('pass');
  });

  it('wav header bytes: true length preserved, corrupt header hard-blocks', () => {
    // Minimal PCM16 WAV: fmt + data, 24000Hz mono, 4 samples.
    const wav = new Uint8Array(44 + 8);
    const view = new DataView(wav.buffer);
    const tag = (o: number, s: string) => { for (let i = 0; i < 4; i++) wav[o + i] = s.charCodeAt(i); };
    tag(0, 'RIFF'); view.setUint32(4, 36 + 8, true); tag(8, 'WAVE');
    tag(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true);
    view.setUint16(22, 1, true); view.setUint32(24, 24000, true);
    view.setUint32(28, 48000, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
    tag(36, 'data'); view.setUint32(40, 8, true);
    const b64 = Buffer.from(wav).toString('base64');
    const head = wavHeaderBytesFromBase64(b64);
    expect(head?.length).toBe(wav.length);
    const run = cleanRun();
    run.audioWavBase64 = b64;
    expect(batch29GateForRun(run).hardBlockedReasons).toEqual([]);
    // Truncated: declared data beyond the payload.
    const truncated = Buffer.from(wav.subarray(0, 46)).toString('base64');
    run.audioWavBase64 = truncated;
    expect(batch29HardBlockReason(run)).toContain('Voice WAV');
    expect(wavHeaderBytesFromBase64('!!!not-base64!!!')).not.toBeNull(); // length math only; header audit blocks
  });
});
