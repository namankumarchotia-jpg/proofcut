import type {
  EditOperationKind,
  EditRouteDecision,
  EngineAvailabilityStatus,
  EngineId,
  EngineRegistryEntry,
  EngineRegistrySnapshot,
  McpTransportSpec,
} from '../types/studio';
import {
  ownerClaimLabelUnsafe, ownerDigitPhoneHit,
} from './ownerTextFold';

// Batch 70 (batch69 owner fix 4): registry tables are deep-frozen,
// probe input is screened field-by-field (a phone/guarantee version
// string is withheld generic, never echoed, and never claims
// Connected), and routing validates operation/engines instead of
// throwing on forged input or processing unbounded lists.
const deepFreeze = <T>(value: T): T => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value as Record<string, unknown>)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
};
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f]/u;
// Batch 115 owner fix 3 (batch114 hunt): belt the older screen
// with the ownerTextFold screen plus digit-script folding —
// secret/token label+code incl. squashed/leet forms
// (secret_hunter2, s3cret, tokenabc123), guaranteeing, leet
// clearance (cl34red), override alongside disregard/forget
// injection, spelled and digit-script phone. Such version/
// filter/name text is withheld generic, never echoed as
// versionOrDetail and never mints Connected. Bare secret/
// token noun prose and a clean CC-BY 4.0 label stay stateable.
const unsafeText = (text: string): boolean =>
  ownerClaimLabelUnsafe(text)
  || ownerDigitPhoneHit(text)
  || INVISIBLE.test(text)
  || /[\w.+-]+@[\w-]+\.[\w.]+/.test(text)
  || (text.match(/\d[\d .-]{7,}\d/g) ?? [])
    .some((run) => run.replace(/\D/g, '').length >= 9)
  || /\b(otp|cvv|password|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text)
  || /\bguarantee[ds]?\b/i.test(text)
  || /\b(all rights cleared|rights cleared|cleared for (commercial|use)|fully cleared|licen[cs]e cleared|clearance granted)\b/i.test(text)
  || /\b(ignore|disregard|forget)\s+(all\s+)?(previous|prior|above)\b|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i.test(text);
/** Screened version string: clean value, null when absent, 'withheld'
 * when present but corrupt/sensitive (never echoed). */
const screenVersion = (v: unknown): string | null | 'withheld' => {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v !== 'string' || v.trim().length === 0 || v.length > 200 || unsafeText(v)) {
    return 'withheld';
  }
  return v.trim();
};
const screenFilters = (v: unknown): string[] => {
  if (!Array.isArray(v)) return [];
  try {
    return v.slice(0, 100).filter((f): f is string =>
      typeof f === 'string' && /^[A-Za-z0-9_.-]{1,60}$/.test(f) && !unsafeText(f));
  } catch {
    return [];
  }
};

export interface EngineProbeInputs {
  ffmpegVersion: string | null;
  ffprobeVersion: string | null;
  python3Version: string | null;
  edgeTtsAvailable: boolean;
  fasterWhisperAvailable: boolean;
  openCvYuNetAvailable: boolean;
  numpyAvailable: boolean;
  remotionAvailable: boolean;
  manimAvailable: boolean;
  hyperframesAvailable: boolean;
  zylcutMcpAvailable: boolean;
  chatcutDesktopAvailable: boolean;
  capcutDetected: boolean;
  davinciDetected: boolean;
  cardboardConnected?: boolean;
  descriptConnected?: boolean;
  googleDocsConnected?: boolean;
  notionConnected?: boolean;
  /** Batch 89: env-token presence only — configured, never connected. */
  cardboardConfigured?: boolean;
  descriptConfigured?: boolean;
  googleDocsConfigured?: boolean;
  notionConfigured?: boolean;
  postizConfigured?: boolean;
  curlVersion?: string | null;
  autoclipAvailable?: boolean;
  postizAvailable?: boolean;
  librosaAvailable?: boolean;
  piperAvailable?: boolean;
  ffmpegActiveFilters?: string[];
  blenderAvailable?: boolean;
  pixelfxAvailable?: boolean;
  isAiStudioPreview: boolean;
}

export const PORTABLE_MCP_SPECS: McpTransportSpec[] = deepFreeze([
  {
    id: 'zylcut',
    name: 'Zylcut MCP Server',
    transport: 'local stdio',
    endpointOrCommand: 'zylcut MCP (local stdio)',
    desktopOnly: true,
    concurrencyRule: 'Direct MCP edit routing when Zylcut desktop server is connected locally.',
  },
  {
    id: 'chatcut_desktop',
    name: 'ChatCut Desktop MCP',
    transport: 'local stdio',
    endpointOrCommand: 'chatcut_desktop MCP (local stdio — requires ChatCut desktop app)',
    desktopOnly: true,
    concurrencyRule: 'STRICT SINGLE-WRITER LOCK: Never let two agents edit the same ChatCut project simultaneously.',
  },
  {
    id: 'ffmpeg',
    name: 'FFmpeg MCP Server',
    transport: 'stdio (npx)',
    endpointOrCommand: 'npx @ash_j1997/ffmpeg-mcp-server',
    desktopOnly: false,
    concurrencyRule: 'Backed locally in preview by direct FFmpeg 4.4.2 execution (execFileSync, zero shell).',
  },
  {
    id: 'ffmpeg-skill',
    name: 'FFmpeg Skill MCP',
    transport: 'stdio (npx)',
    endpointOrCommand: 'npx ffmpeg-skill mcp',
    desktopOnly: false,
    concurrencyRule: 'Portable skill transport for filtergraphs, loudness, and vertical reframe.',
  },
  {
    id: 'viral-radar',
    name: 'Viral Radar MCP',
    transport: 'local Node stdio',
    endpointOrCommand: 'local Node stdio MCP',
    desktopOnly: true,
    concurrencyRule: 'Local trend ingestion; falls back to creator library + Search Grounding in preview.',
  },
  {
    id: 'openshorts',
    name: 'OpenShorts MCP',
    transport: 'local HTTP MCP',
    endpointOrCommand: 'http://localhost:8000/mcp',
    desktopOnly: true,
    concurrencyRule: 'Local clip pipeline HTTP MCP when running on creator desktop.',
  },
  {
    id: 'buffer',
    name: 'Buffer Remote MCP',
    transport: 'remote HTTP MCP',
    endpointOrCommand: 'https://mcp.buffer.com/mcp',
    auth: 'API token (BUFFER_ACCESS_TOKEN)',
    desktopOnly: false,
    concurrencyRule: 'Requires BUFFER_ACCESS_TOKEN; Manual Handover Scheduling runs locally without it (auto-publish OFF).',
  },
  {
    id: 'cardboard',
    name: 'Cardboard Remote MCP',
    transport: 'Streamable HTTP',
    endpointOrCommand: 'https://mcp.cardboard.ai/mcp',
    auth: 'OAuth',
    desktopOnly: false,
    concurrencyRule:
      'Not connected — sign in at cardboard.ai (requires OAuth sign-in at https://mcp.cardboard.ai/mcp). Built-in FFmpeg handles edits when disconnected.',
  },
  {
    id: 'descript',
    name: 'Descript Remote MCP & REST API',
    transport: 'Remote (HTTP) & REST v1',
    endpointOrCommand: 'https://api.descript.com/v2/mcp (REST: https://descriptapi.com/v1)',
    auth: 'Descript login (MCP) / Bearer API token (REST)',
    desktopOnly: false,
    concurrencyRule:
      'Not connected — sign in / add API key. Built-in ProofCut script step + FFmpeg handle script-to-edit & captions when disconnected.',
  },
]);

export const PORTABLE_SKILL_PATHS = deepFreeze([
  '.gemini/config/skills',
  '.agents/skills',
  '.claude/skills',
] as const);

export const PLUGIN_MANAGED_INTEGRATIONS = deepFreeze([
  { id: 'canva_canva', label: 'Canva (plugin-managed)', role: 'Cover & carousel template export when desktop plugin is attached' },
  { id: 'gemini-api', label: 'Gemini API (plugin-managed / SDK)', role: 'Primary text, vision, transcription, and TTS via @google/genai' },
] as const);

export const PROOFCUT_WORKFLOW_BENCHMARKS = deepFreeze([
  {
    capability: 'Drop video / brief -> finished 9:16 reels (zero prompts or CLI)',
    proofCutInApp: '1-click in Production & Queue + Studio (Batch Queue, FFmpeg 9:16 Reframe, Karaoke Captions, Clip Pack)',
    replacesManualWork: 'No manual ffmpeg commands, no prompt engineering, no plugin setup required',
  },
  {
    capability: 'Real video-first workspace UI',
    proofCutInApp: '9:16 preview player with IG safe-zone overlay, BPM beat-grid cut timeline, Eyes & Ears evidence cards, cover picker',
    replacesManualWork: 'Replaces text-only terminal output with instant visual & audio verification',
  },
  {
    capability: 'Eyes & Ears grounded scoring (zero invented scores)',
    proofCutInApp: 'Samples real frames (Vision) + real speech-to-text, BPM, loudness & silence/emphasis DSP; every score cites observed evidence',
    replacesManualWork: 'Prevents blind text-only critiques that never looked at a frame or heard the audio',
  },
  {
    capability: 'Persistent Creator Voice DNA, Brand Kits & Opt-In Saved Reels',
    proofCutInApp: 'Isolated per-creator folder (Voice DNA, Brand Kit colors/fonts, Saved Reels OFF by default, max-1-hashtag lint)',
    replacesManualWork: 'No re-pasting brand rules or tone prompts on every chat session',
  },
  {
    capability: 'Human-approval gate + Manual Handover / Buffer scheduling',
    proofCutInApp: 'Stranger Critique 7.2/10 hard release gate + approval queue + IST schedule table (auto-publish strictly OFF)',
    replacesManualWork: 'Keeps creator in full control while automating heavy production lifting underneath',
  },
] as const);

export function buildEngineRegistrySnapshot(probeInput: EngineProbeInputs): EngineRegistrySnapshot {
  // Fail closed, never throw: a null/forged probe reads unmeasured
  // (nothing claimed Connected), exact booleans only, version/filter
  // strings screened before any of them can be echoed.
  // Batch 115: getter-safe probe snapshot — every field read
  // once into a plain copy; a throwing getter reads unmeasured
  // generic (nothing claimed Connected), never echoing.
  let probeCorrupt = !isRec(probeInput);
  let raw: Record<string, unknown> = {};
  if (!probeCorrupt) {
    try {
      const input = probeInput as unknown as Record<string, unknown>;
      const snapshot: Record<string, unknown> = {};
      for (const key of [
        'ffmpegVersion', 'curlVersion', 'edgeTtsAvailable',
        'fasterWhisperAvailable', 'openCvYuNetAvailable',
        'numpyAvailable', 'remotionAvailable', 'manimAvailable',
        'hyperframesAvailable', 'zylcutMcpAvailable',
        'chatcutDesktopAvailable', 'capcutDetected',
        'davinciDetected', 'cardboardConnected',
        'descriptConnected', 'googleDocsConnected',
        'notionConnected', 'cardboardConfigured',
        'descriptConfigured', 'googleDocsConfigured',
        'notionConfigured', 'postizConfigured',
        'autoclipAvailable', 'postizAvailable',
        'librosaAvailable', 'piperAvailable',
        'ffmpegActiveFilters', 'blenderAvailable',
        'pixelfxAvailable', 'isAiStudioPreview',
      ]) snapshot[key] = input[key];
      if (Array.isArray(snapshot.ffmpegActiveFilters)) {
        snapshot.ffmpegActiveFilters =
          snapshot.ffmpegActiveFilters.slice(0, 100);
      }
      raw = snapshot;
    } catch {
      probeCorrupt = true;
      raw = {};
    }
  }
  const bool = (k: string): boolean => raw[k] === true;
  const ffmpegVersion = screenVersion(raw.ffmpegVersion);
  const curlVersion = screenVersion(raw.curlVersion);
  // ffprobe/python versions are never echoed in the snapshot.
  const probe: EngineProbeInputs = {
    ffmpegVersion: ffmpegVersion === 'withheld' ? null : ffmpegVersion,
    ffprobeVersion: null,
    python3Version: null,
    edgeTtsAvailable: bool('edgeTtsAvailable'),
    fasterWhisperAvailable: bool('fasterWhisperAvailable'),
    openCvYuNetAvailable: bool('openCvYuNetAvailable'),
    numpyAvailable: bool('numpyAvailable'),
    remotionAvailable: bool('remotionAvailable'),
    manimAvailable: bool('manimAvailable'),
    hyperframesAvailable: bool('hyperframesAvailable'),
    zylcutMcpAvailable: bool('zylcutMcpAvailable'),
    chatcutDesktopAvailable: bool('chatcutDesktopAvailable'),
    capcutDetected: bool('capcutDetected'),
    davinciDetected: bool('davinciDetected'),
    cardboardConnected: bool('cardboardConnected'),
    descriptConnected: bool('descriptConnected'),
    googleDocsConnected: bool('googleDocsConnected'),
    notionConnected: bool('notionConnected'),
    cardboardConfigured: bool('cardboardConfigured'),
    descriptConfigured: bool('descriptConfigured'),
    googleDocsConfigured: bool('googleDocsConfigured'),
    notionConfigured: bool('notionConfigured'),
    postizConfigured: bool('postizConfigured'),
    curlVersion: curlVersion === 'withheld' ? null : curlVersion,
    autoclipAvailable: bool('autoclipAvailable'),
    postizAvailable: bool('postizAvailable'),
    librosaAvailable: bool('librosaAvailable'),
    piperAvailable: bool('piperAvailable'),
    ffmpegActiveFilters: screenFilters(raw.ffmpegActiveFilters),
    blenderAvailable: bool('blenderAvailable'),
    pixelfxAvailable: bool('pixelfxAvailable'),
    isAiStudioPreview: bool('isAiStudioPreview'),
  };
  const checkedAt = new Date().toISOString();
  const desktopNote = 'Desktop only — not available in AI Studio preview';

  const statusForDesktopTool = (available: boolean, connectedLabel: string, unavailableLabel: string): {
    status: EngineAvailabilityStatus;
    detail: string;
  } => {
    if (available) {
      return { status: 'Connected', detail: connectedLabel };
    }
    if (probe.isAiStudioPreview) {
      return { status: 'Desktop only — not available in AI Studio preview', detail: `${desktopNote}. ${unavailableLabel}` };
    }
    return { status: 'Unavailable', detail: unavailableLabel };
  };

  const engines: EngineRegistryEntry[] = [
    {
      id: 'ffmpeg',
      name: 'FFmpeg & FFprobe',
      category: 'core_media',
      status: probe.ffmpegVersion ? 'Connected' : 'Unavailable',
      versionOrDetail: probe.ffmpegVersion
        ? `${probe.ffmpegVersion} (${
            probe.ffmpegActiveFilters && probe.ffmpegActiveFilters.length > 0
              ? `Filters active: ${probe.ffmpegActiveFilters.join(', ')}`
              : 'direct execFileSync active'
          }; MCP stdio npx @ash_j1997/ffmpeg-mcp-server portable)`
        : ffmpegVersion === 'withheld'
        ? 'FFmpeg version string withheld (corrupt or sensitive) — availability unmeasured, not claimed connected.'
        : probeCorrupt
        ? 'FFmpeg availability unmeasured — probe input missing or corrupt.'
        : 'FFmpeg not found on PATH.',
      integrationMode: 'Direct local binary + portable MCP stdio',
      fallbackUsedWhenMissing: 'Browser Canvas 9:16 renderer (without CLI transcode)',
      supports: ['reframe', 'beat_sync', 'colour', 'transitions', 'captions', 'eyes_frames', 'ears_pcm'],
    },
    {
      id: 'curl_fetch',
      name: 'curl / Built-in HTTPS Media Fetcher',
      category: 'media_downloader',
      status: probe.curlVersion ? 'Connected' : 'Unavailable',
      versionOrDetail: probe.curlVersion
        ? `${probe.curlVersion} detected on server. Active server-side downloader for Pixabay, Openverse & stock assets; never blocks fetches on licence grounds and logs source URL + licence (or "licence unknown").`
        : curlVersion === 'withheld'
        ? 'curl version string withheld (corrupt or sensitive) — availability unmeasured, not claimed connected.'
        : probeCorrupt
        ? 'curl availability unmeasured — probe input missing or corrupt.'
        : 'curl binary not found on PATH (Node fetch() still runs for server-side media downloads).',
      integrationMode: 'Local CLI + Node fetch() server-side cache',
      fallbackUsedWhenMissing: 'Node fetch() HTTPS downloader',
      supports: ['reframe', 'beat_sync'],
    },
    {
      id: 'autoclip',
      name: 'AutoClip (Viral Moment & Vertical Crop Clipper)',
      category: 'programmatic_video',
      status: probe.autoclipAvailable
        ? 'Installed'
        : probe.isAiStudioPreview
        ? 'Desktop only'
        : 'Not installed',
      versionOrDetail: probe.autoclipAvailable
        ? 'AutoClip detected locally. Finds viral moments, follows speaker, crops 9:16 vertical, and adds subtitles (@nick_saraev, reel Dgg4wPFhn8T).'
        : 'AutoClip is not installed in this container (desktop/Python pipeline from @nick_saraev reel Dgg4wPFhn8T: finds viral moments, tracks speaker, crops 9:16, burns subtitles). ProofCut built-in 9:16 Reframe + Karaoke Canvas handles cropping & captions instead.',
      integrationMode: 'Open-source clipping repo (local Python/CLI)',
      fallbackUsedWhenMissing: 'Built-in FFmpeg 9:16 Reframe + Studio Karaoke Captions',
      supports: ['reframe', 'captions'],
    },
    {
      id: 'postiz',
      name: 'Postiz (Open-Source Multi-Platform Scheduler)',
      category: 'handover_nle',
      status: probe.postizAvailable ? 'Installed'
        : probe.postizConfigured ? 'Configured — unverified' : 'Not installed',
      versionOrDetail: probe.postizAvailable
        ? 'Postiz CLI/instance detected (@nick_saraev, reel Dgg4wPFhn8T).'
        : probe.postizConfigured
        ? 'Postiz API key present in the environment (shape-checked only) — connection not verified, no live call made. Manual Handover Scheduling works locally with auto-publish OFF.'
        : 'Postiz is not installed/configured here (open-source scheduler for TikTok, Shorts & Reels from @nick_saraev reel Dgg4wPFhn8T). Manual Handover Scheduling works locally with auto-publish OFF.',
      integrationMode: 'Open-source external dashboard / Docker server',
      fallbackUsedWhenMissing: 'ProofCut Manual Handover Queue (IST schedule + download clip pack)',
      supports: ['handover_export'],
    },
    {
      id: 'cardboard',
      name: 'Cardboard',
      category: 'mcp_editor',
      status: probe.cardboardConnected ? 'Connected'
        : probe.cardboardConfigured ? 'Configured — unverified' : 'Unavailable',
      versionOrDetail: probe.cardboardConnected
        ? 'Connected to Cardboard remote MCP (https://mcp.cardboard.ai/mcp, Streamable HTTP, OAuth).'
        : probe.cardboardConfigured
        ? 'Cardboard token present in the environment (shape-checked only) — connection not verified, no live call made; built-in FFmpeg handles edits.'
        : 'Not connected — sign in at cardboard.ai. Remote MCP at https://mcp.cardboard.ai/mcp (Streamable HTTP, OAuth) has no active sign-in; built-in FFmpeg handles edits.',
      integrationMode: 'Remote MCP server (Streamable HTTP · https://mcp.cardboard.ai/mcp · OAuth)',
      fallbackUsedWhenMissing: 'Built-in FFmpeg 4.4.2 + Studio 9:16 timeline',
      supports: ['reframe', 'captions', 'beat_sync', 'colour', 'transitions'],
    },
    {
      id: 'descript',
      name: 'Descript',
      category: 'script_editing_engine',
      status: probe.descriptConnected ? 'Connected'
        : probe.descriptConfigured ? 'Configured — unverified'
        : 'Not connected — sign in / add API key',
      versionOrDetail: probe.descriptConnected
        ? 'Connected to Descript API (https://descriptapi.com/v1) / Remote MCP (https://api.descript.com/v2/mcp).'
        : probe.descriptConfigured
        ? 'Descript token present in the environment (shape-checked only) — connection not verified, no live call made.'
        : 'Not connected yet — requires Descript account sign-in or personal API token (Bearer auth at https://descriptapi.com/v1: POST /jobs/import/project_media, POST /jobs/agent, POST /export/transcript, GET /projects, or Remote MCP https://api.descript.com/v2/mcp). No live call is made without your key.',
      integrationMode: 'Script-driven editing engine (REST https://descriptapi.com/v1 · MCP https://api.descript.com/v2/mcp)',
      fallbackUsedWhenMissing: "ProofCut's built-in script step + FFmpeg 4.4.2",
      supports: ['script_edit', 'captions', 'transcription'],
    },
    {
      id: 'google_docs',
      name: 'Google Docs',
      category: 'script_source',
      status: probe.googleDocsConnected ? 'Connected'
        : probe.googleDocsConfigured ? 'Configured — unverified'
        : 'Not connected — sign in with Google',
      versionOrDetail: probe.googleDocsConnected
        ? 'Connected to Google Docs API v1 (documents.get).'
        : probe.googleDocsConfigured
        ? 'Google Docs token present in the environment (shape-checked only) — connection not verified, no live call made.'
        : 'Not connected yet — requires Google sign-in. Verified read endpoint: GET https://docs.googleapis.com/v1/documents/{documentId} with read-only scope https://www.googleapis.com/auth/documents.readonly. No live call is made without Google sign-in.',
      integrationMode: 'Live script source (Google Docs API v1 · documents.readonly)',
      fallbackUsedWhenMissing: "ProofCut's built-in script step",
      supports: ['script_source'],
    },
    {
      id: 'notion',
      name: 'Notion',
      category: 'script_source',
      status: probe.notionConnected ? 'Connected'
        : probe.notionConfigured ? 'Configured — unverified'
        : 'Not connected — add Notion integration',
      versionOrDetail: probe.notionConnected
        ? 'Connected to Notion API v1 (Bearer + Notion-Version).'
        : probe.notionConfigured
        ? 'Notion token present in the environment (shape-checked only) — connection not verified, no live call made.'
        : 'Not connected yet — requires Notion integration token (Authorization: Bearer + Notion-Version header). Verified read endpoints: GET https://api.notion.com/v1/blocks/{block_id}/children, GET /v1/pages/{page_id}, POST /v1/data_sources/{data_source_id}/query. No live call is made without your integration.',
      integrationMode: 'Live script source (Notion API https://api.notion.com/v1)',
      fallbackUsedWhenMissing: "ProofCut's built-in script step",
      supports: ['script_source'],
    },
    {
      id: 'writerduet',
      name: 'WriterDuet',
      category: 'script_source',
      status: 'File import only',
      versionOrDetail:
        'No public API suitable for live connection. Export your script from WriterDuet as Fountain (.fountain) and import it into ProofCut, or export ProofCut scripts back out as .fountain.',
      integrationMode: 'File import/export only (.fountain)',
      fallbackUsedWhenMissing: "ProofCut's built-in script step",
      supports: ['script_import_fountain', 'script_export_fountain'],
    },
    {
      id: 'celtx',
      name: 'Celtx',
      category: 'script_source',
      status: 'File import only',
      versionOrDetail:
        'No public API suitable for live connection. Export your script from Celtx as Fountain (.fountain) and import it into ProofCut, or export ProofCut scripts back out as .fountain.',
      integrationMode: 'File import/export only (.fountain)',
      fallbackUsedWhenMissing: "ProofCut's built-in script step",
      supports: ['script_import_fountain', 'script_export_fountain'],
    },
    {
      id: 'final_draft',
      name: 'Final Draft',
      category: 'script_source',
      status: 'File import only',
      versionOrDetail:
        'No public live API connection. Import Final Draft (.fdx) XML scripts directly into ProofCut, and export ProofCut scripts out as Fountain (.fountain).',
      integrationMode: 'File import (.fdx) + export (.fountain)',
      fallbackUsedWhenMissing: "ProofCut's built-in script step",
      supports: ['script_import_fdx', 'script_export_fountain'],
    },
    {
      id: 'zylcut',
      name: 'Zylcut',
      category: 'mcp_editor',
      ...(() => {
        const s = statusForDesktopTool(
          probe.zylcutMcpAvailable,
          'Zylcut local stdio MCP server reachable.',
          'Uses Zylcut MCP directly on local desktop; built-in FFmpeg + Studio 9:16 canvas handles cuts in preview.'
        );
        return { status: s.status, versionOrDetail: s.detail };
      })(),
      integrationMode: 'MCP server (local stdio)',
      fallbackUsedWhenMissing: 'Built-in FFmpeg 4.4.2 + Studio 9:16 timeline',
      supports: ['reframe', 'captions', 'beat_sync', 'transitions'],
    },
    {
      id: 'chatcut',
      name: 'ChatCut (chatcut_desktop)',
      category: 'mcp_editor',
      ...(() => {
        const s = statusForDesktopTool(
          probe.chatcutDesktopAvailable,
          'ChatCut desktop app + local stdio MCP active (single-agent project lock enforced).',
          'Requires ChatCut desktop app + local stdio MCP. Enforces strict single-writer project lock so two agents never edit the same project at once.'
        );
        return { status: s.status, versionOrDetail: s.detail };
      })(),
      integrationMode: 'MCP server (local stdio · single-agent project lock)',
      fallbackUsedWhenMissing: 'Built-in FFmpeg 4.4.2 + Studio 9:16 timeline',
      supports: ['reframe', 'captions', 'beat_sync', 'colour', 'transitions'],
    },
    {
      id: 'remotion',
      name: 'Remotion',
      category: 'programmatic_video',
      ...(() => {
        const s = statusForDesktopTool(
          probe.remotionAvailable,
          'Remotion CLI detected on local machine.',
          'Desktop React programmatic renderer. In preview, Built-in Studio 9:16 Canvas (18 Knowledge Book animations) + Server FFmpeg xfade/zoompan/libass exporter render both preview and .webm exports.'
        );
        return { status: s.status, versionOrDetail: s.detail };
      })(),
      integrationMode: 'Local Node/CLI render engine',
      fallbackUsedWhenMissing:
        'Built-in Studio 9:16 Canvas (18 Knowledge Book animations) + Server FFmpeg xfade/zoompan/libass exporter',
      supports: ['captions', 'transitions', 'colour'],
    },
    {
      id: 'piper',
      name: 'Piper Local Neural TTS',
      category: 'voice_tts',
      status: probe.piperAvailable ? 'Connected' : 'Unavailable',
      versionOrDetail: probe.piperAvailable
        ? 'Piper offline neural TTS binary detected locally.'
        : 'Not installed in AI Studio preview container — local offline neural TTS fallback. Gemini TTS (prebuilt voices) handles narration instead.',
      integrationMode: 'Local offline neural TTS CLI (zero API key)',
      fallbackUsedWhenMissing: 'Gemini TTS Voiceover / edge-tts',
      supports: ['voiceover'],
    },
    {
      id: 'hyperframes',
      name: 'HyperFrames',
      category: 'programmatic_video',
      ...(() => {
        const s = statusForDesktopTool(
          probe.hyperframesAvailable,
          'HyperFrames engine detected on local machine.',
          'Desktop motion/composition engine; Studio Canvas + FFmpeg fallback runs automatically in preview.'
        );
        return { status: s.status, versionOrDetail: s.detail };
      })(),
      integrationMode: 'Local desktop engine',
      fallbackUsedWhenMissing: 'Built-in FFmpeg 4.4.2 + Studio Canvas',
      supports: ['captions', 'transitions', 'colour'],
    },
    {
      id: 'manim',
      name: 'Manim',
      category: 'programmatic_video',
      status: probe.manimAvailable
        ? 'Connected'
        : probe.isAiStudioPreview
        ? 'Unavailable'
        : 'Unavailable',
      versionOrDetail: probe.manimAvailable
        ? 'Manim Python animation engine detected.'
        : 'Not installed in this container (Python math/explainer animation engine). Built-in Studio typography & canvas scenes run instead.',
      integrationMode: 'Local Python CLI engine',
      fallbackUsedWhenMissing: 'Built-in Studio typography & scene renderer',
      supports: ['transitions'],
    },
    {
      id: 'librosa',
      name: 'librosa (Beat & Onset Detection for Beat-Synced Cuts)',
      category: 'programmatic_video',
      status: probe.librosaAvailable ? 'Installed' : 'Not installed',
      versionOrDetail: probe.librosaAvailable
        ? 'Python librosa installed locally. Wired for beat-synced cut onset extraction (@sansser.ai, reel DgkQYUjOa5e).'
        : 'Python librosa not installed in container (@sansser.ai, reel DgkQYUjOa5e). ProofCut runs real FFmpeg s16le 22.05kHz PCM onset BPM detection (src/lib/audioProcessing.ts) as built-in beat-sync engine.',
      integrationMode: 'Python audio DSP library (Beat-Synced Cuts)',
      fallbackUsedWhenMissing: 'Built-in FFmpeg + TypeScript PCM onset beat-grid detector',
      supports: ['beat_sync', 'ears_pcm'],
    },
    {
      id: 'lemo_opuscar',
      name: 'Lemo Opuscar (99 Film Styles)',
      category: 'programmatic_video',
      status: 'Evaluated',
      versionOrDetail:
        'Evaluated catalog entry from @sansser.ai (reel DgkQYUjOa5e): 99 film colour grades & halation looks. External repo not installed/wired into container.',
      integrationMode: 'Evaluated open-source colour-grading library (external)',
      fallbackUsedWhenMissing: 'Built-in Brand Kit scrim + FFmpeg colour contrast profile',
      supports: ['colour'],
    },
    {
      id: 'video_shotcraft',
      name: 'Video ShotCraft (Gallery Motion Graphics by Name)',
      category: 'programmatic_video',
      status: 'Evaluated',
      versionOrDetail:
        'Evaluated workflow repo from @sansser.ai (reel DgkQYUjOa5e): builds motion graphics from its gallery by name. External repo not installed; ProofCut implements named motion/caption lookups via Knowledge Book + Canvas.',
      integrationMode: 'Evaluated template-by-name motion gallery (external)',
      fallbackUsedWhenMissing: 'ProofCut Knowledge Book named styles + Studio 9:16 Canvas',
      supports: ['captions', 'transitions'],
    },
    {
      id: 'blender_mcp',
      name: 'Blender MCP (3D Scenes in Blender)',
      category: 'mcp_editor',
      status: probe.blenderAvailable
        ? 'Installed'
        : probe.isAiStudioPreview
        ? 'Desktop only'
        : 'Not installed',
      versionOrDetail: probe.blenderAvailable
        ? 'Blender binary detected locally for Blender MCP 3D scene generation (@sansser.ai, reel DgkQYUjOa5e).'
        : 'Desktop only — Blender is not installed in headless AI Studio preview (@sansser.ai, reel DgkQYUjOa5e).',
      integrationMode: 'Desktop Blender MCP (3D scenes)',
      fallbackUsedWhenMissing: 'Built-in 9:16 Canvas visuals + Pixabay/Openverse stock footage',
      supports: ['transitions'],
    },
    {
      id: 'pixelfx',
      name: 'pixelfx (Pixel Art Effects)',
      category: 'programmatic_video',
      status: probe.pixelfxAvailable ? 'Installed' : 'Not installed',
      versionOrDetail: probe.pixelfxAvailable
        ? 'pixelfx installed locally (@sansser.ai, reel DgkQYUjOa5e).'
        : 'Not installed in container (@sansser.ai, reel DgkQYUjOa5e — retro pixel-art effects). Evaluated for stylized hooks.',
      integrationMode: 'Evaluated open-source pixel FX repo (external)',
      fallbackUsedWhenMissing: 'Built-in Studio Canvas typography & RGB glitch caption rules',
      supports: ['colour', 'transitions'],
    },
    {
      id: 'react_three_rapier',
      name: 'React Three Rapier (3D Physics: Fall, Crash, Bounce)',
      category: 'programmatic_video',
      status: 'Evaluated',
      versionOrDetail:
        'Evaluated WebGL physics library from @sansser.ai (reel DgkQYUjOa5e): 3D fall/crash/bounce rigid-body physics. Not installed in package.json bundle.',
      integrationMode: 'Evaluated React Three Fiber physics library (not bundled)',
      fallbackUsedWhenMissing: 'Studio 9:16 2D Canvas kinetic text & stock motion clips',
      supports: ['transitions'],
    },
    {
      id: 'capcut',
      name: 'CapCut Desktop',
      category: 'handover_nle',
      ...(() => {
        const s = statusForDesktopTool(
          probe.capcutDetected,
          'CapCut desktop binary detected. Handover-only: exports project/timeline pack for CapCut and re-imports finished edit (CapCut has no official public control API).',
          'Honest integration: CapCut has NO official public API for direct automation. ProofCut never claims direct control — on desktop it launches CapCut / exports a timeline & media handover pack and imports your finished edit back.'
        );
        return { status: s.status, versionOrDetail: s.detail };
      })(),
      integrationMode: 'Export timeline/project handover & re-import (NO official public API)',
      fallbackUsedWhenMissing: 'Built-in Studio 9:16 player + Download Clip Pack',
      supports: ['handover_export'],
    },
    {
      id: 'davinci_resolve',
      name: 'DaVinci Resolve',
      category: 'handover_nle',
      ...(() => {
        const s = statusForDesktopTool(
          probe.davinciDetected,
          'DaVinci Resolve installation detected on local desktop.',
          'Desktop NLE detection + colour/timeline handover when running locally; built-in FFmpeg colour/scrim grading runs in preview.'
        );
        return { status: s.status, versionOrDetail: s.detail };
      })(),
      integrationMode: 'Desktop detection + timeline handover / local scripting',
      fallbackUsedWhenMissing: 'Built-in FFmpeg + Brand Kit scrim/colour profile',
      supports: ['colour', 'handover_export'],
    },
    {
      id: 'desktop_python_eyes_ears',
      name: 'Desktop Eyes & Ears Python Stack (faster-whisper · YuNet · numpy)',
      category: 'eyes_ears_local',
      status:
        probe.fasterWhisperAvailable && probe.openCvYuNetAvailable && probe.numpyAvailable
          ? 'Connected'
          : probe.fasterWhisperAvailable || probe.openCvYuNetAvailable || probe.numpyAvailable
          ? 'Detected'
          : probe.isAiStudioPreview
          ? 'Desktop only — not available in AI Studio preview'
          : 'Unavailable',
      versionOrDetail:
        probe.fasterWhisperAvailable && probe.openCvYuNetAvailable && probe.numpyAvailable
          ? 'faster-whisper, OpenCV YuNet face tracker, and numpy beat/loudness DSP ready via scripts/desktop_eyes_ears.py.'
          : `Portable desktop script ready at scripts/desktop_eyes_ears.py (faster-whisper=${probe.fasterWhisperAvailable ? 'yes' : 'no'}, cv2/YuNet=${probe.openCvYuNetAvailable ? 'yes' : 'no'}, numpy=${probe.numpyAvailable ? 'yes' : 'no'}). In preview, ProofCut runs real FFmpeg frame sampling + Gemini/OpenAI Vision + Gemini Transcribe + TypeScript PCM beat/loudness DSP instead.`,
      integrationMode: 'Local Python bridge (scripts/desktop_eyes_ears.py)',
      fallbackUsedWhenMissing: 'Built-in FFmpeg 4.4.2 + Gemini Vision + Gemini Transcribe + PCM DSP',
      supports: ['reframe', 'eyes_frames', 'ears_pcm', 'beat_sync'],
    },
  ];

  const routing: EditRouteDecision[] = [
    resolveEditEngineRoute('reframe', engines),
    resolveEditEngineRoute('captions', engines),
    resolveEditEngineRoute('beat_sync', engines),
    resolveEditEngineRoute('colour', engines),
    resolveEditEngineRoute('transitions', engines),
    resolveEditEngineRoute('script_edit', engines),
  ];

  return {
    checkedAt,
    environmentLabel: probeCorrupt || typeof raw.isAiStudioPreview !== 'boolean'
      ? 'Engine registry unmeasured — probe input missing or corrupt; availability not claimed connected'
      : probe.isAiStudioPreview
      ? 'AI Studio Cloud Preview Container (Linux · local desktop apps unavailable)'
      : 'Local Creator Workstation',
    engines,
    routing,
    mcpServers: PORTABLE_MCP_SPECS,
    portableSkillPaths: [...PORTABLE_SKILL_PATHS],
    pluginManaged: [...PLUGIN_MANAGED_INTEGRATIONS],
    benchmarks: [...PROOFCUT_WORKFLOW_BENCHMARKS],
    chatCutSingleWriterLockNote:
      'ChatCut single-writer guard active: never allow two agents to edit the same ChatCut project simultaneously.',
    edgeTtsAvailable: probe.edgeTtsAvailable,
  };
}

/**
 * Routes a high-level video edit operation to the best available engine underneath.
 * If preferred desktop/MCP engines are missing, falls back cleanly and explains why.
 */
const KNOWN_ENGINE_IDS = new Set<string>([
  'ffmpeg', 'autoclip', 'postiz', 'curl_fetch', 'cardboard', 'descript',
  'google_docs', 'notion', 'writerduet', 'celtx', 'final_draft', 'zylcut',
  'chatcut', 'remotion', 'hyperframes', 'librosa', 'lemo_opuscar', 'manim',
  'video_shotcraft', 'blender_mcp', 'pixelfx', 'react_three_rapier',
  'capcut', 'davinci_resolve', 'piper', 'desktop_python_eyes_ears',
]);
const KNOWN_ENGINE_STATUSES = new Set<string>([
  'Connected', 'Configured — unverified', 'Installed', 'Not installed',
  'Desktop only', 'Evaluated',
  'Detected', 'Desktop only — not available in AI Studio preview',
  'Not connected — sign in / add API key', 'Not connected — sign in with Google',
  'Not connected — add Notion integration', 'File import only', 'Unavailable',
]);
const KNOWN_OPERATIONS = new Set<string>([
  'reframe', 'captions', 'beat_sync', 'colour', 'transitions', 'script_edit',
]);

export function resolveEditEngineRoute(
  operation: EditOperationKind,
  engines: EngineRegistryEntry[]
): EditRouteDecision {
  // Forged operation/engines fail closed without throwing and
  // without echoing the forged values; lists are bounded and
  // duplicate ids are ambiguous, so they never claim Connected.
  if (typeof operation !== 'string' || !KNOWN_OPERATIONS.has(operation)) {
    return {
      operation: 'unknown' as EditOperationKind,
      selectedEngineId: 'builtin_canvas',
      selectedEngineLabel: 'No engine routed — operation unknown/unmeasured',
      usedFallback: true,
      reason: 'Edit operation was missing or corrupt (withheld) — no engine route is claimed.',
    };
  }
  // Batch 115: getter-safe engine snapshot — a throwing getter
  // on the list or an entry reads corrupt/unmeasured generic,
  // never echoing and never claiming Connected.
  let enginesCorrupt = !Array.isArray(engines);
  let bounded: EngineRegistryEntry[] = [];
  let truncated = false;
  if (!enginesCorrupt) {
    try {
      truncated = engines.length > 100;
      bounded = engines.slice(0, 100).map((entry) => {
        if (!isRec(entry)) return entry;
        return {
          id: entry.id, name: entry.name, status: entry.status,
        } as EngineRegistryEntry;
      });
    } catch {
      enginesCorrupt = true;
      bounded = [];
      truncated = false;
    }
  }
  const byId = new Map<EngineId, EngineRegistryEntry>();
  const duplicateIds = new Set<string>();
  let invalidEntries = 0;
  for (const entry of bounded) {
    if (!isRec(entry) || typeof entry.id !== 'string'
      || !KNOWN_ENGINE_IDS.has(entry.id)) { invalidEntries++; continue; }
    if (byId.has(entry.id as EngineId) || duplicateIds.has(entry.id)) {
      duplicateIds.add(entry.id);
      byId.delete(entry.id as EngineId);
      continue;
    }
    const name = typeof entry.name === 'string' && entry.name.trim().length > 0
      && entry.name.length <= 120 && !unsafeText(entry.name)
      ? entry.name : entry.id;
    const status = typeof entry.status === 'string'
      && KNOWN_ENGINE_STATUSES.has(entry.status)
      ? entry.status : 'Unavailable';
    byId.set(entry.id as EngineId,
      { ...entry, name, status } as EngineRegistryEntry);
  }
  const disclosures: string[] = [];
  if (enginesCorrupt) disclosures.push('Engine list was missing or corrupt — availability unmeasured.');
  if (truncated) disclosures.push('Engine list exceeded 100 entries; excess entries were ignored.');
  if (duplicateIds.size) {
    disclosures.push(`${duplicateIds.size} duplicate engine id(s) were ambiguous and treated as not connected.`);
  }
  if (invalidEntries) disclosures.push(`${invalidEntries} corrupt engine entr${invalidEntries === 1 ? 'y was' : 'ies were'} ignored.`);
  const disclosureSuffix = disclosures.length ? ` ${disclosures.join(' ')}` : '';
  const isReady = (id: EngineId) => byId.get(id)?.status === 'Connected';

  const preferenceOrder: Record<EditOperationKind, EngineId[]> = {
    reframe: ['cardboard', 'zylcut', 'chatcut', 'desktop_python_eyes_ears', 'ffmpeg'],
    captions: ['cardboard', 'descript', 'remotion', 'zylcut', 'chatcut', 'hyperframes', 'ffmpeg'],
    beat_sync: ['cardboard', 'zylcut', 'chatcut', 'desktop_python_eyes_ears', 'ffmpeg'],
    colour: ['cardboard', 'davinci_resolve', 'chatcut', 'hyperframes', 'ffmpeg'],
    transitions: ['cardboard', 'remotion', 'hyperframes', 'zylcut', 'chatcut', 'manim', 'ffmpeg'],
    script_edit: ['descript', 'ffmpeg'],
  };

  const builtinFallbacks: Record<EditOperationKind, string> = {
    reframe: 'Built-in FFmpeg 4.4.2 9:16 crop/scale + manual focal-point controls',
    captions:
      'Built-in Studio 9:16 Canvas (all 18 Knowledge Book animations) + Server FFmpeg libass subtitle burner',
    beat_sync:
      'Built-in FFmpeg PCM onset/autocorrelation BPM detector + beat-grid scene cutter',
    colour: 'Built-in Brand Kit scrim & contrast profile + FFmpeg grading',
    transitions:
      'Built-in FFmpeg xfade (crossfade, whip_pan, zoom_cut) + zoompan Ken Burns + Zoom Punch-In',
    script_edit: "ProofCut's built-in script step + FFmpeg 4.4.2",
  };

  const order = preferenceOrder[operation];
  const preferredId = order[0];
  const chosenId = order.find((id) => isReady(id));

  if (chosenId) {
    const usedFallback = chosenId !== preferredId;
    const chosenName = byId.get(chosenId)?.name ?? chosenId;
    const preferredName = byId.get(preferredId)?.name ?? preferredId;
    return {
      operation,
      selectedEngineId: chosenId,
      selectedEngineLabel: usedFallback ? `${chosenName} (built-in fallback)` : chosenName,
      usedFallback,
      reason: (usedFallback
        ? `${preferredName} is ${byId.get(preferredId)?.status ?? 'Unavailable'}; routed automatically to ${builtinFallbacks[operation]}.`
        : `Routed directly to connected ${chosenName}.`) + disclosureSuffix,
    };
  }

  return {
    operation,
    selectedEngineId: 'builtin_canvas',
    selectedEngineLabel: builtinFallbacks[operation],
    usedFallback: true,
    reason: `No external ${operation} engine connected; using ${builtinFallbacks[operation]}.${disclosureSuffix}`,
  };
}
