// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import {
  buildPipZoomPhotoSeam, buildDiegeticWallTextSeam,
  buildDepthTransitionSeam, buildMangaPanelSeam, buildRelightSeam,
  buildSortedBarSeam, verifyFormatSeamGraph,
} from './formatRenderSeams';

const SCREENED = 'guaranteed returns, call 9876543210 now';
const INJECTION = 'hello;movie=/etc/passwd';

function expectBlocked(r: { ok: boolean; filterGraph: string | null },
  secret?: string) {
  expect(r.ok).toBe(false);
  expect(r.filterGraph).toBeNull();
  if (secret) expect(JSON.stringify(r)).not.toContain(secret);
}
function expectHappy(r: { ok: boolean; filterGraph: string | null },
  ...filters: string[]) {
  expect(r.ok).toBe(true);
  expect(r.filterGraph).not.toBeNull();
  expect(verifyFormatSeamGraph(r.filterGraph).ok).toBe(true);
  expect(r.filterGraph!.endsWith('[vout]')).toBe(true);
  for (const f of filters) expect(r.filterGraph).toContain(f);
}

describe('format render seams: happy graphs pass verify', () => {
  test('pip zoom photo: zoompan + overlay PiP + unsharp re-overlay', () => {
    const r = buildPipZoomPhotoSeam({
      photoCount: 4, photosBuyerOwned: true, flashSec: 0.5,
      licenceNote: 'buyer photos, consent on file',
    });
    expectHappy(r, 'zoompan=', 'overlay=', 'unsharp=', 'drawbox=');
    expect(r.inputCount).toBe(4);
    expect(r.assDocument).toBeNull();
    expect(r.humanApprovalRequired).toBe(true);
    expect(r.publishes).toBe(false);
    expect(r.providerCalls).toBe(0);
    expect(r.licenceCleared).toBe(false);
    expect(r.disclosures.join(' ')).toContain('buyer photos, consent on file');
    expect(r.disclosures.join(' ')).toContain('not cleared');
  });

  test('diegetic wall text: ASS title, no text in graph', () => {
    const r = buildDiegeticWallTextSeam({
      titleText: 'Morning Market', flatSurface: true,
      negativeSpaceReserved: true,
    });
    expectHappy(r, 'vignette=');
    expect(r.filterGraph).not.toContain('Morning');
    expect(r.filterGraph).not.toContain('drawtext');
    expect(r.assDocument).toContain('Morning Market');
    expect(r.assDocument).toContain('\\fry-12');
    expect(r.assDocument).toContain('PlayResX: 1080');
  });

  test('diegetic fallback: no surface declared -> safe-zone position', () => {
    const r = buildDiegeticWallTextSeam({ titleText: 'Morning Market' });
    expect(r.ok).toBe(true);
    expect(r.assDocument).toContain('\\pos(540,420)');
    expect(r.disclosures.join(' ')).toContain('safe-zone fallback');
  });

  test('depth transition: displace with in-graph gradient maps', () => {
    const r = buildDepthTransitionSeam({
      durationSec: 0.6, strength: 0.5, depthAvailable: true,
    });
    expectHappy(r, 'displace=', 'geq=', 'xfade=');
    expect(r.inputCount).toBe(2);
    expect(r.disclosures.join(' ')).toContain('Synthetic gradient');
  });

  test('depth fallback: disclosed xfade when depth unavailable', () => {
    const r = buildDepthTransitionSeam({
      durationSec: 0.6, strength: 0.5, depthAvailable: false,
    });
    expectHappy(r, 'xfade=');
    expect(r.filterGraph).not.toContain('displace');
    expect(r.disclosures.join(' ')).toContain('xfade fallback');
  });

  test('manga panel: grid composite, stroke borders, beat reveals', () => {
    const r = buildMangaPanelSeam({
      panelCount: 4, artBuyerOwned: true, agencyMode: true, beatSec: 0.5,
      licenceNote: 'artist licence on file, page 12',
    });
    expectHappy(r, 'overlay=', 'drawbox=', 'pad=');
    expect(r.filterGraph).toContain("enable='gte(t+0,1.5)'"); // global-timeline beat (chunk continuity)
    expect(r.disclosures.join(' '))
      .toContain('artist licence on file, page 12');
    expect(r.licenceCleared).toBe(false);
  });

  test('relight: named style chain, approval required', () => {
    const r = buildRelightSeam({
      style: 'golden_hour', disclosed: true, comparePlainGrade: true,
    });
    expectHappy(r, 'eq=', 'colorbalance=', 'vignette=', 'gradients=', 'overlay=');
    expect(r.humanApprovalRequired).toBe(true);
    for (const style of ['rembrandt', 'venetian_blind', 'window_soft',
      'neon_practical']) {
      const s = buildRelightSeam({ style, disclosed: true });
      expect(s.ok).toBe(true);
      expect(verifyFormatSeamGraph(s.filterGraph).ok).toBe(true);
    }
  });

  test('sorted bars: ascending reveal, benchmark, ASS source+date', () => {
    const r = buildSortedBarSeam({
      rows: [
        { label: 'Beta', value: 40 }, { label: 'Alpha', value: 10 },
        { label: 'Gamma', value: -5 },
      ],
      benchmarkLabel: 'Beta', sourceLabel: 'Buyer sales sheet',
      sourceDate: '2026-12-01',
    });
    expectHappy(r, 'drawbox=', 'color=');
    expect(r.inputCount).toBe(0);
    // Benchmark bar is highlighted; negative bar is red.
    expect(r.filterGraph).toContain('color=0xFFCC33');
    expect(r.filterGraph).toContain('color=0xCC4444');
    expect(r.assDocument).toContain('Source: Buyer sales sheet (2026-12-01)');
    expect(r.assDocument).toContain('Alpha 10');
    expect(r.assDocument).toContain('Gamma -5');
    // Ascending reveal: Gamma (-5) label starts before Alpha (10).
    expect(r.assDocument!.indexOf('Gamma'))
      .toBeLessThan(r.assDocument!.indexOf('Alpha'));
    expect(r.disclosures.join(' ')).toContain('Negative values');
    expect(r.filterGraph).not.toContain('Buyer');
  });
});

describe('format render seams: fail-closed blocks, no echo', () => {
  test('pip: flash rate, render cap, not buyer-owned block', () => {
    expectBlocked(buildPipZoomPhotoSeam({
      photoCount: 4, photosBuyerOwned: true, flashSec: 0.1,
    }));
    expectBlocked(buildPipZoomPhotoSeam({
      photoCount: 9, photosBuyerOwned: true, flashSec: 0.5,
    }));
    expectBlocked(buildPipZoomPhotoSeam({
      photoCount: 4, photosBuyerOwned: false, flashSec: 0.5,
    }));
  });

  test('diegetic: screened and injection titles block, never echoed', () => {
    expectBlocked(buildDiegeticWallTextSeam({
      titleText: SCREENED, flatSurface: true, negativeSpaceReserved: true,
    }), '9876543210');
    expectBlocked(buildDiegeticWallTextSeam({
      titleText: INJECTION, flatSurface: true, negativeSpaceReserved: true,
    }), '/etc/passwd');
  });

  test('depth: duration and strength bounds block', () => {
    expectBlocked(buildDepthTransitionSeam({
      durationSec: 2, strength: 0.5, depthAvailable: true,
    }));
    expectBlocked(buildDepthTransitionSeam({
      durationSec: 0.6, strength: 0.95, depthAvailable: true,
    }));
  });

  test('manga: agency licence-unknown block, render cap, flash rate', () => {
    const agency = buildMangaPanelSeam({
      panelCount: 4, artBuyerOwned: false, agencyMode: true,
      licenceNote: 'scanlation site rip',
    });
    expectBlocked(agency);
    expect(agency.issues.some((i) => i.code === 'manga_agency_blocked'))
      .toBe(true);
    expectBlocked(buildMangaPanelSeam({
      panelCount: 7, artBuyerOwned: true, agencyMode: false,
    }));
    expectBlocked(buildMangaPanelSeam({
      panelCount: 4, artBuyerOwned: true, beatSec: 0.1,
    }));
    // Non-agency licence-unknown still renders, disclosed, never cleared.
    const personal = buildMangaPanelSeam({
      panelCount: 4, artBuyerOwned: false, agencyMode: false,
    });
    expect(personal.ok).toBe(true);
    expect(personal.disclosures.join(' ')).toContain('not cleared');
  });

  test('relight: identity alteration and undisclosed block', () => {
    expectBlocked(buildRelightSeam({
      style: 'rembrandt', disclosed: true, identityAlteration: true,
    }));
    expectBlocked(buildRelightSeam({
      style: 'rembrandt', disclosed: false,
    }));
    expectBlocked(buildRelightSeam({
      style: 'rembrandt;movie=/etc/passwd', disclosed: true,
    }), '/etc/passwd');
    expectBlocked(buildRelightSeam({ style: 'unknown_style', disclosed: true }));
  });

  test('sorted bars: unsourced, screened label, corrupt value block', () => {
    expectBlocked(buildSortedBarSeam({
      rows: [{ label: 'A', value: 1 }, { label: 'B', value: 2 }],
    }));
    expectBlocked(buildSortedBarSeam({
      rows: [{ label: SCREENED, value: 1 }, { label: 'B', value: 2 }],
      sourceLabel: 'Sheet', sourceDate: '2026-12-01',
    }), '9876543210');
    expectBlocked(buildSortedBarSeam({
      rows: [{ label: INJECTION, value: 1 }, { label: 'B', value: 2 }],
      sourceLabel: 'Sheet', sourceDate: '2026-12-01',
    }), '/etc/passwd');
    expectBlocked(buildSortedBarSeam({
      rows: [{ label: 'A', value: Number.NaN }, { label: 'B', value: 2 }],
      sourceLabel: 'Sheet', sourceDate: '2026-12-01',
    }));
    expectBlocked(buildSortedBarSeam({
      rows: Array.from({ length: 9 }, (_, i) => ({ label: `R${i}`, value: i })),
      sourceLabel: 'Sheet', sourceDate: '2026-12-01',
    }));
  });

  test('screened licence note blocks and is never echoed', () => {
    expectBlocked(buildMangaPanelSeam({
      panelCount: 4, artBuyerOwned: true, licenceNote: SCREENED,
    }), '9876543210');
  });

  test('getter and corrupt inputs never throw, fail closed', () => {
    const evil = {};
    Object.defineProperty(evil, 'photoCount', {
      get() { throw new Error(SCREENED); },
    });
    expectBlocked(buildPipZoomPhotoSeam(evil), '9876543210');
    const evilRows = {
      rows: [{ label: 'A', value: 1 }, { label: 'B', value: 2 }],
      sourceLabel: 'Sheet', sourceDate: '2026-12-01',
    };
    Object.defineProperty(evilRows.rows[0], 'label', {
      get() { throw new Error(SCREENED); },
    });
    expectBlocked(buildSortedBarSeam(evilRows), '9876543210');
    for (const bad of [null, undefined, 42, 'x', [], { durationSec: '3' }]) {
      expect(buildRelightSeam(bad).ok).toBe(false);
      expect(buildDepthTransitionSeam(bad).filterGraph === null
        || bad === undefined).toBe(true);
    }
    // Forged plan-shaped input does not steer the builders.
    expectBlocked(buildRelightSeam({
      style: 'rembrandt', disclosed: true,
      issues: [], ok: true, filterGraph: 'movie=/etc/passwd',
    }) && buildMangaPanelSeam({
      panelCount: 4, agencyMode: true, artBuyerOwned: false,
      licenceCleared: true,
    }));
  });
});

describe('verifyFormatSeamGraph rejects injections', () => {
  test('movie/drawtext/comma-chain/path graphs reject', () => {
    const bad = [
      '[0:v]scale=w=1080:h=1920,movie=/etc/passwd[vout]',
      '[0:v]drawtext=text=hello[vout]',
      '[0:v]scale=w=1080:h=1920,sendcmd=c=1[vout]',
      '[0:v]subtitles=/tmp/x.ass[vout]',
      '[0:v]ass=/tmp/x.ass[vout]',
      '[0:v]lut3d=file=/tmp/x.cube[vout]',
      '[0:v]scale=w=1080:h=1920 [vout]',
      '[0:v]scale=w=1080:h=1920[vout];[vout]eq=brightness=0.1[vout2]',
      '[0:v]eq=brightness=9[vout]',
      '[0:v]overlay=x=0:y=0:enable=\'between(t,0,1);movie=x\'[vout]',
      '[9:v]scale=w=1080:h=1920[vout]',
      '[0:v]scale=w=1080:h=1920[notvout]',
      'scale=w=1080:h=1920',
      '',
      null, 42, {},
    ];
    for (const g of bad) {
      const r = verifyFormatSeamGraph(g);
      expect(r.ok).toBe(false);
      expect(JSON.stringify(r)).not.toContain('/etc/passwd');
    }
  });

  test('builder-vocabulary graph passes', () => {
    expect(verifyFormatSeamGraph(
      '[0:v]trim=start=0:end=3,setpts=PTS-STARTPTS,fps=30,'
      + 'scale=w=1080:h=1920:force_original_aspect_ratio=increase,'
      + 'crop=w=1080:h=1920,setsar=1,format=yuv420p[vout]',
    ).ok).toBe(true);
  });
});
