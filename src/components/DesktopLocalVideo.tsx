import { useEffect, useState } from 'react';
import { Clapperboard, FolderOpen, Loader2 } from 'lucide-react';
import {
  formatFileSize,
  getDesktopBridge,
  validateDesktopEncoderStatus,
  validateDesktopExtractResult,
  validateDesktopLocalFile,
  validateDesktopProbe,
  type DesktopEncoderStatus,
  type DesktopLocalFile,
  type DesktopProbe,
} from '../lib/desktopBridge';

/**
 * Desktop-only affordance: open a local video in place (multi-GB, no
 * upload), probe it, and extract a vertical segment with the GPU
 * encoder when available. Renders nothing in the web app.
 */
export function DesktopLocalVideo() {
  const bridge = getDesktopBridge();
  const [file, setFile] = useState<DesktopLocalFile | null>(null);
  const [probe, setProbe] = useState<DesktopProbe | null>(null);
  const [encoder, setEncoder] = useState<DesktopEncoderStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [startSec, setStartSec] = useState(0);
  const [endSec, setEndSec] = useState(30);

  useEffect(() => {
    if (!bridge) return;
    bridge.encoderStatus().then((v) => setEncoder(validateDesktopEncoderStatus(v))).catch(() => setEncoder(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!bridge) return null;

  async function open() {
    setError(null);
    setNotice(null);
    try {
      const pickedRaw = await bridge!.openVideoFile();
      if (!pickedRaw) return;
      // Bridge returns are validated before they state as facts.
      const picked = validateDesktopLocalFile(pickedRaw);
      if (!picked) {
        setError('Desktop bridge returned a corrupt file record — nothing opened.');
        return;
      }
      setFile(picked);
      setProbe(validateDesktopProbe(await bridge!.probeLocalFile(picked.path)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open that file.');
    }
  }

  async function extract() {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const out = validateDesktopExtractResult(
        await bridge!.extractSegment({ path: file.path, startSec, endSec }),
      );
      if (!out) {
        setError('Desktop bridge returned a corrupt extract result — segment unconfirmed.');
        return;
      }
      setNotice(
        `Vertical segment saved (${out.hardware ? 'GPU' : 'CPU'} encode: ${out.encoderUsed}). ` +
          'It is a local file — nothing was uploaded or posted.',
      );
      await bridge!.revealInFolder(out.outputPath);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Segment extraction failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="border border-[#C6CCE4] rounded-xl bg-[#FFFFFF] p-5 space-y-3">
      <h3 className="text-sm font-semibold text-[#171A2E] flex items-center gap-2">
        <Clapperboard className="w-4 h-4 text-[#B92C14]" /> Desktop: open a local video
      </h3>
      <p className="text-sm text-[#454B66]">
        Pick a video already on this computer — even a multi-GB file. It stays on your disk;
        nothing is uploaded.
        {encoder ? ` Export encoder: ${encoder.label}.` : ''}
      </p>
      <button
        type="button"
        onClick={open}
        className="inline-flex items-center gap-2 px-4 py-2 rounded-[10px] bg-[#B92C14] text-white text-sm font-medium min-h-[44px]"
      >
        <FolderOpen className="w-4 h-4" /> Open local video
      </button>
      {file && (
        <p className="text-sm text-[#171A2E]">
          {file.name} · {formatFileSize(file.sizeBytes)}
          {probe?.durationSec
            ? ` · ${Math.round(probe.durationSec)}s · ${probe.width ?? '?'}×${probe.height ?? '?'} · ${probe.videoCodec ?? 'unknown codec'}`
            : ''}
        </p>
      )}
      {file && (
        <div className="flex flex-wrap items-end gap-3 text-sm">
          <label className="space-y-1">
            <span className="block text-[#454B66]">Start (seconds)</span>
            <input
              type="number"
              min={0}
              value={startSec}
              onChange={(e) => setStartSec(Number(e.target.value))}
              className="border border-[#8B93B8] rounded-[10px] px-3 py-2 w-28"
            />
          </label>
          <label className="space-y-1">
            <span className="block text-[#454B66]">End (seconds)</span>
            <input
              type="number"
              min={1}
              value={endSec}
              onChange={(e) => setEndSec(Number(e.target.value))}
              className="border border-[#8B93B8] rounded-[10px] px-3 py-2 w-28"
            />
          </label>
          <button
            type="button"
            disabled={busy}
            onClick={extract}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-[10px] border border-[#B92C14] text-[#B92C14] font-medium min-h-[44px] disabled:opacity-50"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            Extract vertical segment
          </button>
        </div>
      )}
      {notice && <p role="status" className="text-sm text-[#0E6647]">{notice}</p>}
      {error && (
        <p role="alert" className="text-sm text-[#991B1B]">
          {error}
        </p>
      )}
    </section>
  );
}
