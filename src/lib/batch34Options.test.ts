// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test} from 'bun:test';
import { findClips, scoreHookText} from './clipFinder';
import { applyTemplate, deriveTemplateFromRun, sanitizeTemplate} from './reelTemplate';
import { assessStakeIntake, isTopicCopy} from './stakeIntake';
import { lintCaption} from './captionLint';
import { buildAfterEffectsSpec, buildPremiereXml} from './timelineExport';
import { encodeWavPcm16, measurePcm16Loudness, normalizeWavBase64} from './audioProcessing';
import { planCoverVariants} from './postingPackage';
import {
BATCH34_OWNER_FIXES, strictCaptionScene, strictClipFinder, strictLoudnessFinish,
strictPostingPackage, strictStakeIntake, strictTemplateApply, strictTimelineExport,
} from './batch34Options';

const wav64 = (samples: Int16Array) => Buffer.from(encodeWavPcm16(samples, 24000, 1)).toString('base64');
const templateFixture = () => {
const run = {
id: 'r1', title: 'T', hook: 'I lost 5000 rupees', buyerDetail: 'lost 5000 rupees rent',
scenes: [
{ durationSec: 3, onScreenCaption: 'lost 5000 rupees', voiceoverLine: 'I lost 5000 rupees on rent', visualSourceType: 'stock', fallbackRung: 'stock'},
{ durationSec: 3, onScreenCaption: 'now it works', voiceoverLine: 'now it works daily', visualSourceType: 'text_card', fallbackRung: 'text_card'},
],
musicTrack: { bpm: 120, licence: 'unknown'},
} as never;
const d = deriveTemplateFromRun(run, { name: 'x', niche: 'finance', format: 'list'});
if (!d.ok) throw new Error(d.errors.join(';'));
return d.template;
};
const applyTexts = (t: ReturnType<typeof templateFixture>) =>
Object.fromEntries(t.textSlots.map((s) => [s.id, 'short text here']));

describe('batch34 stakeIntake', () => {
test('batch35 source fix: non-string withheld, Unicode placeholder withheld, Hindi topic copy detected', () => {
const bad = assessStakeIntake({ niche: 'finance', answers: { figure: 123 as never}});
expect(bad.bindingReady).toBe(false);
expect(bad.fieldAssessments[0].status).toBe('invalid');
expect(bad.sendableDetail).toBe('');
const uni = assessStakeIntake({ niche: 'finance', topic: 'rent', answers: { figure: '【your amount】 rupees', named_cost_or_object: 'kept in savings account and earned nothing'}});
expect(uni.sendableDetail).not.toContain('【');
expect(uni.withheldSegments).toContain('Your figure');
const hindi = 'मेरा किराया हर महीने बढ़ता गया और बचत खत्म हो गई';
expect(isTopicCopy(hindi, hindi)).toBe(true);
expect(assessStakeIntake({ niche: 'finance', topic: hindi, buyerDetail: hindi}).sendableDetail).toBe('');
});
test('strict blocks corrupt/placeholder/copy, passes binding detail', () => {
expect(strictStakeIntake({ niche: 'finance', answers: { figure: 123}}).verdict).toBe('block');
expect(strictStakeIntake({ niche: 'finance', topic: 'rent', answers: { figure: ' rupees'}}).verdict).toBe('block');
const hindi = 'मेरा किराया हर महीने बढ़ता गया और बचत खत्म हो गई';
expect(strictStakeIntake({ niche: 'finance', topic: hindi, buyerDetail: hindi}).verdict).toBe('block');
expect(strictStakeIntake({ niche: 'finance', topic: 'rent', answers: { figure: '5000 rupees'}}).verdict).toBe('block');
const ok = strictStakeIntake({
niche: 'finance', topic: 'idle cash',
answers: { figure: '40000 rupees', named_cost_or_object: 'kept in my savings account and earned 1200 rupees'},
});
expect(ok.verdict).not.toBe('block');
expect(ok.value?.bindingReady).toBe(true);
});
});

describe('batch34 clipFinder', () => {
const seg = (a: number, b: number, t: string) => ({ startSec: a, endSec: b, text: t});
const good = [seg(0, 40, 'I lost 5000 rupees on rent. Then I changed everything and now it works.')];
test('batch35 source fix: Infinity rejected no candidate, Hindi hook measured, abbreviation protected', () => {
const inf = findClips([seg(0, Infinity, 'I lost 5000 rupees on rent. Then it works.')], { minSec: 1, maxSec: 10000});
expect(inf.candidates).toEqual([]);
expect(inf.inputProblems.length).toBeGreaterThan(0);
expect(scoreHookText('मैंने ५००० रुपये खोए, फिर सब बदल गया?').score).toBeGreaterThan(15);
const abbr = findClips([seg(0, 40, 'Dr. Rao paid Rs. 5000 rent every month. Then I changed everything and now it works.')]);
expect(abbr.candidates[0].hookLine).toContain('Dr. Rao paid Rs. 5000');
});
test('strict blocks corrupt/overlap/non-ascii, passes clean window', () => {
expect(strictClipFinder({ segments: [seg(0, Infinity, 'I lost rent money. Then it works.')]}).verdict).toBe('block');
expect(strictClipFinder({ segments: [...good,...good]}).verdict).toBe('block');
expect(strictClipFinder({ segments: good, options: { minSec: 60, maxSec: 30}}).verdict).toBe('block');
expect(strictClipFinder({ segments: good, options: { faceBoxes: [{ tSec: 1, x: NaN, y: 0, w: 0.2, h: 0.2}]}}).verdict).toBe('block');
expect(strictClipFinder({ segments: [seg(0, 40, 'मेरा किराया हर महीने बढ़ता गया। फिर मैंने सब बदल दिया और अब काम करता है।')]}).verdict).toBe('warn');
expect(strictClipFinder({ segments: [seg(0, 40, 'ମୋ ଭଡ଼ା ପ୍ରତି ମାସ ବଢ଼ିଲା। ତାପରେ ମୁଁ ସବୁ ବଦଳାଇଲି ଏବଂ ଏବେ କାମ କରୁଛି।')]}).verdict).toBe('block');
const ok = strictClipFinder({ segments: good});
expect(ok.verdict).toBe('warn');
expect(ok.value?.candidates[0].autoPublishEnabled).toBe(false);
expect(ok.value?.candidates[0].licenceNote).toContain('licence unknown');
});
});

describe('batch34 captionLint + ASS', () => {
test('batch35 source fix: invented/negated caption mismatch, Hindi measured, Odia unmeasured', () => {
expect(lintCaption({ sceneNumber: 1, onScreenCaption: 'lost 99999 rupees', voiceoverLine: 'I lost 100 rupees on rent this month'})?.code).toBe('caption_voiceover_mismatch');
expect(lintCaption({ sceneNumber: 1, onScreenCaption: 'rent never ate savings', voiceoverLine: 'rent ate my savings every single month'})?.code).toBe('caption_voiceover_mismatch');
expect(lintCaption({ sceneNumber: 1, onScreenCaption: 'किराया मेरी बचत खा गया', voiceoverLine: 'किराया मेरी बचत खा गया हर महीने'})).toBeNull();
expect(lintCaption({ sceneNumber: 1, onScreenCaption: 'ଭଡ଼ା ମୋ ସଞ୍ଚୟ ଖାଇଗଲା', voiceoverLine: 'ଭଡ଼ା ମୋ ସଞ୍ଚୟ ଖାଇଗଲା ପ୍ରତି ମାସ'})?.code).toBe('unmeasured_caption');
expect(lintCaption({ sceneNumber: 1, onScreenCaption: null as never, voiceoverLine: 'x'})?.code).toBe('invalid_caption_input');
});
test('strict blocks mismatch/corrupt, passes aligned caption', () => {
expect(strictCaptionScene({ sceneNumber: 1, onScreenCaption: 'lost 99999 rupees', voiceoverLine: 'I lost 100 rupees on rent this month'}).verdict).toBe('block');
expect(strictCaptionScene({ sceneNumber: 1, onScreenCaption: 'rent never ate savings', voiceoverLine: 'rent ate my savings every single month'}).verdict).toBe('block');
expect(strictCaptionScene({ sceneNumber: 1, onScreenCaption: null, voiceoverLine: 'x'}).verdict).toBe('block');
expect(strictCaptionScene({ sceneNumber: 1, onScreenCaption: '{\\pos(0,0)}rent ate savings', voiceoverLine: 'rent ate my savings monthly'}).verdict).toBe('block');
expect(strictCaptionScene({ sceneNumber: 1, onScreenCaption: 'rent ate savings', voiceoverLine: 'rent ate my savings monthly', backingAlpha: NaN}).verdict).toBe('block');
const ok = strictCaptionScene({ sceneNumber: 1, onScreenCaption: 'rent ate savings', voiceoverLine: 'rent ate my savings every month', backingAlpha: 0.8});
expect(ok.verdict).toBe('pass');
expect(strictCaptionScene({ sceneNumber: 1, onScreenCaption: 'किराया मेरी बचत खा गया', voiceoverLine: 'किराया मेरी बचत खा गया हर महीने'}).verdict).toBe('pass');
});
});

describe('batch34 reelTemplate', () => {
test('batch35 source fix: sanitize catches blind spots, ready blocked on mismatch/NaN/unknown licence', () => {
const t = templateFixture();
for (const mut of [
(x: never) => { (x as { clipSlots: { sceneIndex: number}[]}).clipSlots[0].sceneIndex = 99;},
(x: never) => { (x as { totalDurationSec: number}).totalDurationSec = 999;},
(x: never) => { (x as { bgmSlot: { licenceNote: string}}).bgmSlot.licenceNote = 'Fully cleared for commercial use forever.';},
(x: never) => { (x as { numberSlots: { labelHint: string}[]}).numberSlots[0].labelHint = '5000 rupees secret';},
]) {
const c = structuredClone(t); mut(c as never);
expect(sanitizeTemplate(c).ok).toBe(false);
}
const share = structuredClone(t); share.clipSlots[0].shareOfReel = 7;
expect(sanitizeTemplate(share).ok).toBe(false);
const mismatch = applyTemplate(t, {
topic: 'new topic', buyerDetail: 'grew 40 percent', texts: applyTexts(t),
footage: [{ id: 'f1', durationSec: Infinity, width: 1080, height: 1920, licence: 'unknown', commercialAllowed: true}],
bgm: { bpm: 120, licence: 'unknown', commercialAllowed: true},
});
expect(mismatch.ready).toBe(false);
expect(mismatch.scenePlan[0].numberBindings[0].display).toBe('40 percent');
});
test('strict blocks blind spots + corrupt apply, passes honest apply', () => {
const t = templateFixture();
const bad = structuredClone(t); bad.clipSlots[0].sceneIndex = 99;
expect(strictTemplateApply(bad, { topic: 'new topic'}).verdict).toBe('block');
const cleared = structuredClone(t); cleared.bgmSlot.licenceNote = 'Fully cleared for commercial use forever.';
expect(strictTemplateApply(cleared, { topic: 'new topic'}).verdict).toBe('block');
expect(strictTemplateApply(t, {
topic: 'new topic', buyerDetail: 'grew 40 percent', texts: applyTexts(t),
footage: [{ id: 'f1', durationSec: 4, width: 1080, height: 1920, licence: 'CC0', commercialAllowed: true}],
bgm: { bpm: 120, licence: 'CC0', commercialAllowed: true},
}).verdict).toBe('block');
expect(strictTemplateApply(t, {
topic: 'new topic', buyerDetail: 'lost 7000 rupees', texts: applyTexts(t),
footage: [{ id: 'f1', durationSec: NaN, width: NaN, height: 0, licence: 'CC0', commercialAllowed: true}],
bgm: { bpm: NaN, licence: 'CC0', commercialAllowed: true},
}).verdict).toBe('block');
const ok = strictTemplateApply(t, {
topic: 'new topic', buyerDetail: 'lost 7000 rupees', texts: applyTexts(t),
footage: [{ id: 'f1', durationSec: 4, width: 1080, height: 1920, licence: 'CC0', commercialAllowed: true}],
bgm: { bpm: 120, licence: 'CC0', commercialAllowed: true},
});
expect(ok.verdict).toBe('warn');
expect(ok.value?.ready).toBe(true);
expect(ok.value?.autoPublish).toBe(false);
});
});

describe('batch34 postingPackage', () => {
test('batch35 source fix: forged cover hook ignored + corrupt frame times dropped', () => {
const covers = planCoverVariants(
{ stakeText: 'I lost rent money', niche: 'finance', nicheHashtags: []},
[{ id: 'h', shape: 'verdict', text: 'Won 999999 rupees guaranteed', hook: scoreHookText('x'), tournamentRank: 1, inventedClaim: false, note: ''}],
[Infinity, -5, NaN],
);
expect(covers).toEqual([]);
const honest = planCoverVariants(
{ stakeText: 'I lost rent money', niche: 'finance', nicheHashtags: []},
[{ id: 'h', shape: 'verdict', text: 'Won 999999 rupees guaranteed', hook: scoreHookText('x'), tournamentRank: 1, inventedClaim: false, note: ''}],
[0.5, 1.5, 3],
);
expect(honest.length).toBe(3);
expect(honest.every((c) => !c.text.includes('999999'))).toBe(true);
expect(honest.every((c) => Number.isFinite(c.frameTimeSec))).toBe(true);
});
test('strict blocks unattested digits/corrupt frames, passes supplied stake', () => {
const base = { stakeText: 'I lost 5000 rupees on rent', niche: 'finance', nicheHashtags: ['finance', 'viral2026']};
expect(strictPostingPackage({...base, payoffText: 'You will earn 888888 rupees'}).verdict).toBe('block');
expect(strictPostingPackage(base, { frameTimesSec: [Infinity]}).verdict).toBe('block');
expect(strictPostingPackage({ stakeText: 'rent', niche: 'finance', nicheHashtags: []}).verdict).toBe('block');
const ok = strictPostingPackage(base, { frameTimesSec: [0.5, 1.5, 3]});
expect(ok.verdict).toBe('warn');
expect(ok.value?.autoPublishEnabled).toBe(false);
expect(ok.value?.hashtags).toEqual(['#finance']);
expect(ok.value?.coverVariants.every((c) => Number.isFinite(c.frameTimeSec))).toBe(true);
});
});

describe('batch34 timelineExport', () => {
const scene = (o: Record<string, unknown> = {}) => ({
durationSec: 2, captionText: 'rent ate savings', spokenLine: 'rent ate my savings',
captionPosition: 'lower_third', captionAnimationClass: 'pop',
// Batch 94: commercial claim carries source/asset evidence —
// a bare CC0 label alone now forces commercialAllowed false.
visual: { filePath: '/media/a.mp4', licence: 'CC0', commercialAllowed: true, source: 'Pexels', assetId: 'a1'},...o,
});
test('batch35 source fix: -- comment sanitised, anchor safe, NC licence not commercial, no clamp-invented scene', () => {
const out = buildPremiereXml({ title: 't', referenceNote: 'a -- b', scenes: [scene()] as never});
expect(out.xml).toContain('<!-- Reference: a - - b -->');
expect(out.meta.inputProblems.length).toBeGreaterThan(0);
const ae = buildAfterEffectsSpec({ title: 't', scenes: [scene({ captionPosition: 'constructor'})] as never});
expect(ae.comp.layers[1].text?.anchor).toEqual({ x: 0.5, y: 0.72 });
expect(ae.metadata.inputProblems.length).toBeGreaterThan(0);
const nc = buildPremiereXml({ title: 't', scenes: [scene({ visual: { filePath: '/a.mp4', licence: 'CC BY-NC 4.0', commercialAllowed: true}})] as never});
expect(nc.meta.licenceLedger[0].commercialAllowed).toBe(false);
expect(nc.meta.licenceLedger[0].licence).toBe('CC BY-NC 4.0');
// Batch 54 owner fix (pinned flip): corrupt-only scenes leave an
// empty export, which is rejected instead of shipped at 0s.
expect(() => buildPremiereXml({ title: 't', scenes: [{ durationSec: Infinity}]})).toThrow(/rejected/);
const longLicence = `${'CC BY 4.0 '.repeat(30)}unknown tail`;
const long = buildPremiereXml({ title: 't', scenes: [scene({ visual: { filePath: '/a.mp4', licence: longLicence, commercialAllowed: true}})] as never});
expect(long.meta.licenceLedger[0].licence).toBe(longLicence.trim());
expect(long.meta.licenceLedger[0].commercialAllowed).toBe(false);
});
test('strict blocks corrupt/restrictive, passes verbatim-licence export', () => {
expect(strictTimelineExport({ title: 't', referenceNote: 'a -- b', scenes: [scene()]}).verdict).toBe('block');
expect(strictTimelineExport({ title: 't', scenes: [scene({ captionPosition: 'constructor'})]}).verdict).toBe('block');
expect(strictTimelineExport({ title: 't', scenes: [scene({ visual: { filePath: '/a.mp4', licence: 'CC BY-NC 4.0', commercialAllowed: true}})]}).verdict).toBe('block');
expect(strictTimelineExport({ title: 't', scenes: [{ durationSec: Infinity}]}).verdict).toBe('block');
expect(strictTimelineExport({ title: 't', scenes: []}).verdict).toBe('block');
const ok = strictTimelineExport({ title: 't', scenes: [scene()]});
expect(ok.verdict).toBe('warn');
expect(ok.value?.meta.licenceLedger[0].licence).toBe('CC0');
expect(ok.value?.meta.autoPublish).toBe(false);
expect(ok.value?.xml).toContain('licence=CC0');
});
});

describe('batch34 loudness', () => {
test('batch35 source fix: normalized:false on missed target + clipped input, real short duration', () => {
const quiet = normalizeWavBase64(wav64(new Int16Array(24000).fill(100)));
expect(quiet.report.normalized).toBe(false);
expect(quiet.report.rmsDb).toBeLessThan(-30);
const clipped = normalizeWavBase64(wav64(new Int16Array(24000).fill(32767)));
expect(clipped.report.normalized).toBe(false);
expect(clipped.report.preClipped).toBeGreaterThan(0);
expect(measurePcm16Loudness(new Int16Array(1000).fill(16000), 24000, 1).durationSec).toBe(0.04);
});
test('strict blocks quiet/clipped/short/corrupt, passes on-level take', () => {
expect(strictLoudnessFinish(wav64(new Int16Array(24000).fill(100))).verdict).toBe('block');
expect(strictLoudnessFinish(wav64(new Int16Array(24000).fill(32767))).verdict).toBe('block');
expect(strictLoudnessFinish(wav64(new Int16Array(1000).fill(4000))).verdict).toBe('block');
expect(strictLoudnessFinish('not-base64!!').verdict).toBe('block');
expect(strictLoudnessFinish(wav64(new Int16Array(24000).fill(4000)), { peakCeilingDb: 0}).verdict).toBe('block');
const ok = strictLoudnessFinish(wav64(new Int16Array(24000).fill(4000)));
expect(ok.verdict).toBe('warn');
expect(Math.abs((ok.value?.rmsDb?? 0) + 19)).toBeLessThanOrEqual(1.5);
expect(ok.value?.durationSec).toBe(1);
});
});

test('batch34 owner fixes ranked', () => {
expect(BATCH34_OWNER_FIXES.length).toBe(7);
expect(BATCH34_OWNER_FIXES[0]).toContain('stakeIntake');
});
