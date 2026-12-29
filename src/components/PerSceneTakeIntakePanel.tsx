import { useMemo, useRef, useState } from 'react';
import type { CreatorWorkspace, ReelRun } from '../types/studio';
import { apiFetchJson, formatApiErrorForUi } from '../lib/apiClient';
import { resolveVoiceCeiling } from '../lib/humanVoice';
import {
  buildPerSceneTakePlan,
  type PerSceneTakeInput,
} from '../lib/perSceneTakeIntake';

/**
 * 21 Dec per-scene human-take intake. Disclosed TTS caps voice and
 * originality (panel: 2/10 both, creator material 0/8); this is the
 * creator-material path out — record or upload one short take per
 * scene line, each bound to that line + the whole script hash.
 * Intake never relabels the voice human: the run stays disclosed
 * synthetic TTS until assembled human audio replaces it.
 */
export function PerSceneTakeIntakePanel(props: {
  creatorId: string;
  run: ReelRun;
  onWorkspaceUpdated: (ws: CreatorWorkspace) => void;
}) {
  const { run } = props;
  const plan = useMemo(() => buildPerSceneTakePlan(run.scenes), [run.scenes]);
  const ceiling = resolveVoiceCeiling({
    audioVoicePath: run.audioVoicePath,
    hasAudio: Boolean(run.audioWavBase64),
    voiceName: run.audioVoiceName,
    scenes: run.scenes,
  });
  const accepted = new Set((run.perSceneTakes ?? []).map((t) => t.sceneIndex));
  const [busyScene, setBusyScene] = useState<number | null>(null);
  const [recordingScene, setRecordingScene] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startedRef = useRef(0);

  async function submitTake(take: PerSceneTakeInput) {
    setBusyScene(take.sceneIndex);
    setNotice(null);
    try {
      const data = await apiFetchJson<{
        assessment: { label: string };
        workspace: CreatorWorkspace;
      }>(`/api/creators/${props.creatorId}/reels/${run.id}/per-scene-takes`, {
        method: 'POST',
        timeoutMs: 60_000,
        body: { takes: [take] },
      });
      props.onWorkspaceUpdated(data.workspace);
      setNotice(data.assessment.label);
    } catch (err) {
      setNotice(`Take not accepted: ${formatApiErrorForUi(err)}`);
    } finally {
      setBusyScene(null);
    }
  }

  function audioDurationSec(file: Blob): Promise<number | null> {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(file);
      const audio = new Audio();
      audio.onloadedmetadata = () => {
        URL.revokeObjectURL(url);
        resolve(Number.isFinite(audio.duration) ? audio.duration : null);
      };
      audio.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
      audio.src = url;
    });
  }

  function blobToDataUrl(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ''));
      reader.onerror = () => reject(new Error('read failed'));
      reader.readAsDataURL(blob);
    });
  }

  async function handleUpload(sceneIndex: number, file: File | null) {
    if (!file) return;
    const item = plan.items[sceneIndex];
    const durationSec = await audioDurationSec(file);
    await submitTake({
      sceneIndex,
      source: 'upload',
      scriptHash: item.scriptHash,
      lineHash: item.lineHash,
      durationSec,
      byteSize: file.size,
      mimeType: file.type || null,
      alignment: null,
      audioBase64: await blobToDataUrl(file),
    });
  }

  async function toggleRecord(sceneIndex: number) {
    if (recordingScene === sceneIndex) {
      recorderRef.current?.stop();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        setRecordingScene(null);
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType });
        const item = plan.items[sceneIndex];
        void blobToDataUrl(blob).then((audioBase64) => submitTake({
          sceneIndex,
          source: 'record',
          scriptHash: item.scriptHash,
          lineHash: item.lineHash,
          durationSec: Math.max(0.3, (performance.now() - startedRef.current) / 1000),
          byteSize: blob.size,
          mimeType: recorder.mimeType || null,
          alignment: null,
          audioBase64,
        }));
      };
      recorderRef.current = recorder;
      startedRef.current = performance.now();
      recorder.start();
      setRecordingScene(sceneIndex);
    } catch {
      setNotice('Microphone unavailable — upload a take for this scene instead.');
    }
  }

  if (plan.items.length === 0) return null;
  return (
    <div className="border border-[#C6CCE4] bg-[#FFFFFF] p-3 space-y-2">
      <h4 className="text-sm font-semibold text-[#171A2E]">
        Human voice, scene by scene ({accepted.size}/{plan.items.length} takes in)
      </h4>
      <p className="text-xs text-[#454B66]">{ceiling.label}</p>
      <p className="text-xs text-[#454B66]">
        {run.perSceneTakeIntakeLabel ?? plan.label} Next step: {ceiling.nextStep}
      </p>
      <ol className="space-y-2">
        {plan.items.map((item) => (
          <li key={item.sceneIndex} className="border border-[#C6CCE4] p-2 text-xs">
            <p className="text-[#171A2E]">
              Scene {item.sceneIndex + 1}
              {accepted.has(item.sceneIndex) ? ' — take accepted (bound to this line)' : ''}
              : “{item.line}”
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busyScene !== null
                  || (recordingScene !== null && recordingScene !== item.sceneIndex)}
                onClick={() => void toggleRecord(item.sceneIndex)}
                className="min-h-11 border border-[#8B93B8] bg-[#FFFFFF] px-3 py-1.5 text-sm font-medium text-[#171A2E] disabled:opacity-50"
              >
                {recordingScene === item.sceneIndex ? 'Stop recording' : 'Record this line'}
              </button>
              <label className="text-sm text-[#171A2E]">
                or upload take{' '}
                <input
                  type="file"
                  accept="audio/*"
                  disabled={busyScene !== null}
                  onChange={(e) => void handleUpload(
                    item.sceneIndex, e.target.files?.[0] ?? null)}
                />
              </label>
              {busyScene === item.sceneIndex ? <span>Checking take…</span> : null}
            </div>
          </li>
        ))}
      </ol>
      {notice ? <p role="status" className="text-xs text-[#454B66]">{notice}</p> : null}
    </div>
  );
}
