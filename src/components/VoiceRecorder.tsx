import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Check, Mic, MicOff, Play, RotateCcw, Square, Trash2, Volume2 } from 'lucide-react';
import {
  type HumanVoiceTake,
  MIC_UNAVAILABLE_MESSAGE,
  checkMicSupport,
  formatHumanVoiceStatus,
  isValidHumanVoiceTake,
  loadHumanVoiceTake,
  mapMicError,
  isTakeStaleForScript,
  removeHumanVoiceTake,
  saveHumanVoiceTake,
  scriptHashForLines,
} from '../lib/humanVoice';
import {
  GUIDED_COUNTDOWN_SEC,
  assessGuidedMarksAlignment,
  buildGuidedRecordingPlan,
  estimateGuidedDrift,
  guidedCountdownState,
  guidedReadiness,
  guidedRetakeGuidance,
  guidedSegmentAtElapsed,
  guidedTeleprompterState,
} from '../lib/guidedRecording';

interface VoiceRecorderProps {
  projectId: string;
  scriptLines: string[];
  scriptDurationsSec?: number[];
  initialTake?: HumanVoiceTake | null;
  onTakeChange: (take: HumanVoiceTake | null) => void;
  activeVoiceLabel?: string;
  /** Batch 8: when a run is selected, Keep Take also uploads the take
   * to the server, hash-bound to this script; the server aligns it,
   * replaces the run voice and resets approval. */
  runId?: string;
  onUploadGuidedTake?: (
    take: HumanVoiceTake,
    scriptLines: string[]
  ) => Promise<{ ok: boolean; message: string }>;
}

export function VoiceRecorder({
  projectId,
  scriptLines,
  scriptDurationsSec,
  initialTake,
  onTakeChange,
  activeVoiceLabel,
  runId,
  onUploadGuidedTake,
}: VoiceRecorderProps) {
  const [keptTake, setKeptTake] = useState<HumanVoiceTake | null>(() => {
    if (isValidHumanVoiceTake(initialTake)) return initialTake;
    return loadHumanVoiceTake(projectId);
  });

  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [recordingElapsedSec, setRecordingElapsedSec] = useState(0);
  const [manualSegment, setManualSegment] = useState<number | null>(null);
  const [pendingTake, setPendingTake] = useState<HumanVoiceTake | null>(null);
  const [micError, setMicError] = useState<string | null>(null);
  // Batch 10 one-sitting teleprompter: countdown before the recorder
  // starts, Next-line tap marks for an honest drift estimate, and the
  // marks-based alignment estimate shown after stopping.
  const [countdownDisplay, setCountdownDisplay] = useState<number | 'Go' | null>(null);
  const [lineMarks, setLineMarks] = useState<Array<number | null>>([]);
  const [takeAlignmentNote, setTakeAlignmentNote] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const streamRef = useRef<MediaStream | null>(null);
  const countdownTimerRef = useRef<number | null>(null);
  const discardOnStopRef = useRef(false);
  const restartOnStopRef = useRef(false);
  const lineMarksRef = useRef<Array<number | null>>([]);

  // Sync if projectId changes or external initialTake updates
  useEffect(() => {
    const loaded = loadHumanVoiceTake(projectId);
    setKeptTake(loaded);
    setPendingTake(null);
    onTakeChange(loaded);
  }, [projectId]);

  // Clean up timer and streams on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (countdownTimerRef.current) window.clearInterval(countdownTimerRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  async function handleStartRecording() {
    setMicError(null);
    setStatusNotice(null);

    // 1. Check browser mediaDevices support
    const supportCheck = checkMicSupport(typeof navigator !== 'undefined' ? navigator : undefined);
    if (supportCheck) {
      setMicError(supportCheck.message);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      // Determine mime type supported
      let mimeType = 'audio/webm';
      if (typeof MediaRecorder !== 'undefined') {
        if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) {
          mimeType = 'audio/webm;codecs=opus';
        } else if (MediaRecorder.isTypeSupported('audio/mp4')) {
          mimeType = 'audio/mp4';
        } else if (MediaRecorder.isTypeSupported('audio/ogg')) {
          mimeType = 'audio/ogg';
        }
      }

      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        if (discardOnStopRef.current) {
          discardOnStopRef.current = false;
          if (streamRef.current) {
            streamRef.current.getTracks().forEach((t) => t.stop());
            streamRef.current = null;
          }
          if (restartOnStopRef.current) {
            restartOnStopRef.current = false;
            void handleStartRecording();
          }
          return;
        }
        const rawBlob = new Blob(audioChunksRef.current, { type: recorder.mimeType || mimeType });
        const elapsedSec = (Date.now() - startTimeRef.current) / 1000;
        const durationSeconds = Math.max(0.5, Math.round(elapsedSec * 10) / 10);

        // Convert Blob to data URL for storage & instant playback
        try {
          const dataUrl = await blobToDataUrl(rawBlob);
          const take: HumanVoiceTake = {
            audioDataUrl: dataUrl,
            mimeType: recorder.mimeType || mimeType,
            durationSeconds,
            recordedAt: new Date().toISOString(),
          };

          if (isValidHumanVoiceTake(take)) {
            setPendingTake(take);
            // Batch 10 proof bridge: marks -> same alignment bar the
            // server uses. Estimate only; upload alignment decides.
            const plan = buildGuidedRecordingPlan({ lines: scriptLines, durationsSec: scriptDurationsSec });
            setTakeAlignmentNote(assessGuidedMarksAlignment(plan, lineMarksRef.current).note);
            setStatusNotice(`Take recorded (${Math.round(take.durationSeconds)}s). Play back below, then click "Keep Take".`);
          } else {
            setMicError('Recording was empty. Please check your mic and try again.');
          }
        } catch {
          setMicError('Failed to process recorded audio. No take was saved — try again, or configure a TTS provider in Setup & Health.');
        }

        // Clean up tracks
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((t) => t.stop());
          streamRef.current = null;
        }
      };

      // Batch 10: mic is already live (permission prompt cannot eat
      // the countdown) but the recorder has NOT started — countdown
      // silence never lands in the take. One sitting: 3-2-1-Go, then
      // read line 1 on Go.
      setLineMarks([0]);
      lineMarksRef.current = [0];
      setTakeAlignmentNote(null);
      setManualSegment(null);
      setRecordingSeconds(0);
      setRecordingElapsedSec(0);
      const pressTime = Date.now();
      setCountdownDisplay(guidedCountdownState(0).display);
      countdownTimerRef.current = window.setInterval(() => {
        const state = guidedCountdownState((Date.now() - pressTime) / 1000);
        setCountdownDisplay(state.display);
        if (state.phase !== 'go') return;
        if (countdownTimerRef.current) window.clearInterval(countdownTimerRef.current);
        countdownTimerRef.current = null;
        window.setTimeout(() => setCountdownDisplay(null), 600);
        recorder.start(250);
        setIsRecording(true);
        startTimeRef.current = Date.now();
        timerRef.current = window.setInterval(() => {
          const elapsed = (Date.now() - startTimeRef.current) / 1000;
          setRecordingSeconds(Math.floor(elapsed));
          setRecordingElapsedSec(elapsed);
        }, 100);
      }, 100);
    } catch (err) {
      const mapped = mapMicError(err);
      setMicError(mapped.message);
      setIsRecording(false);
      if (timerRef.current) window.clearInterval(timerRef.current);
    }
  }

  function handleStopRecording() {
    if (!mediaRecorderRef.current || mediaRecorderRef.current.state === 'inactive') return;
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setIsRecording(false);
    mediaRecorderRef.current.stop();
  }

  function handleCancelCountdown() {
    if (countdownTimerRef.current) window.clearInterval(countdownTimerRef.current);
    countdownTimerRef.current = null;
    setCountdownDisplay(null);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setStatusNotice('Countdown cancelled — nothing was recorded.');
  }

  /** Retake guidance in action: discard this sitting and re-countdown.
   * Single lines cannot be spliced (server aligns one whole take). */
  function handleRestartTake() {
    if (!mediaRecorderRef.current || mediaRecorderRef.current.state === 'inactive') return;
    discardOnStopRef.current = true;
    restartOnStopRef.current = true;
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = null;
    setIsRecording(false);
    setPendingTake(null);
    mediaRecorderRef.current.stop();
  }

  async function handleKeepTake() {
    if (!pendingTake || !isValidHumanVoiceTake(pendingTake)) return;
    // Bind the take to the exact script it was read from.
    const boundTake: HumanVoiceTake = {
      ...pendingTake,
      scriptLines: [...scriptLines],
      scriptHash: scriptHashForLines(scriptLines),
    };
    const ok = saveHumanVoiceTake(projectId, boundTake);
    if (!ok) return;
    setKeptTake(boundTake);
    setPendingTake(null);
    onTakeChange(boundTake);
    if (runId && onUploadGuidedTake) {
      setStatusNotice(`Saved human take (${Math.round(boundTake.durationSeconds)}s). Uploading to this reel for alignment…`);
      const result = await onUploadGuidedTake(boundTake, scriptLines);
      setStatusNotice(result.message);
    } else {
      setStatusNotice(`Saved human take (${Math.round(boundTake.durationSeconds)}s) for this project. Pipeline now uses human voice.`);
    }
  }

  function handleRerecord() {
    setPendingTake(null);
    setStatusNotice(null);
  }

  function handleDiscardKeptTake() {
    removeHumanVoiceTake(projectId);
    setKeptTake(null);
    setPendingTake(null);
    setStatusNotice('Human voice take deleted. Reverted to AI voice fallback.');
    onTakeChange(null);
  }

  const guidedPlan = useMemo(() => buildGuidedRecordingPlan({ lines: scriptLines, durationsSec: scriptDurationsSec }), [scriptLines, scriptDurationsSec]);
  const currentSegment = manualSegment ?? (isRecording ? guidedSegmentAtElapsed(guidedPlan, recordingElapsedSec) : 0);
  const teleprompter = guidedTeleprompterState(guidedPlan, recordingElapsedSec, { manualIndex: manualSegment });
  const drift = estimateGuidedDrift(guidedPlan, {
    elapsedSec: recordingElapsedSec,
    manualIndex: manualSegment,
    lineStartMarksSec: lineMarks,
  });
  const retake = guidedRetakeGuidance({
    currentIndex: teleprompter.currentIndex,
    totalLines: guidedPlan.segments.length,
    currentDriftSec: drift.currentDriftSec,
  });
  const readiness = guidedReadiness({
    lines: scriptLines,
    durationsSec: scriptDurationsSec,
    micBlocked: Boolean(micError),
    takeStale: Boolean(keptTake && isTakeStaleForScript(keptTake.scriptHash, scriptLines)),
  });
  const isCountingDown = countdownDisplay !== null && !isRecording;
  const activeTake = pendingTake || keptTake;
  const isTakePlayable = Boolean(activeTake && isValidHumanVoiceTake(activeTake));

  return (
    <section className="border border-[#C6CCE4] p-4 bg-[#FFFFFF] space-y-4">
      {/* Header & Status Indicator */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#C6CCE4] pb-3">
        <div className="flex items-center gap-2">
          <Mic className={`w-4 h-4 ${keptTake ? 'text-[#B92C14]' : 'text-[#4E5570]'}`} />
          <h3 className="text-sm font-semibold text-[#171A2E]">
            Record Your Voice (Pipeline Step · Human Voice Track)
          </h3>
        </div>
        <div className="flex items-center gap-2 text-xs font-mono">
          <span
            className={`px-2 py-0.5 border ${
              keptTake
                ? 'border-[#B92C14] text-[#B92C14] bg-[#FFF3D6]'
                : 'border-[#8B93B8] text-[#4E5570] bg-[#E7EAF6]'
            }`}
          >
            {formatHumanVoiceStatus(keptTake)}
          </span>
        </div>
      </div>

      {/* Honest Mic Unavailable Banner */}
      {micError && (
        <div
          role="alert"
          className="border border-[#B92C14] bg-[#DDE2F2] p-3 text-xs font-mono text-[#171A2E] flex items-start gap-2.5"
        >
          <AlertTriangle className="w-4 h-4 text-[#B92C14] shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="font-semibold text-[#B92C14]">{MIC_UNAVAILABLE_MESSAGE}</p>
            <p className="text-[#454B66]">
              Microphone access was denied, not found, or unsupported in this browser. The pipeline continues seamlessly with AI voiceover.
            </p>
          </div>
        </div>
      )}

      {/* Status Notice */}
      {statusNotice && (
        <div role="status" className="border border-[#8B93B8] bg-[#DDE2F2] p-2.5 text-xs font-mono text-[#171A2E] flex items-center gap-2">
          <Check className="w-3.5 h-3.5 text-[#B92C14] shrink-0" />
          <span>{statusNotice}</span>
        </div>
      )}

      {/* Batch 8: stale take — script changed after recording */}
      {keptTake && isTakeStaleForScript(keptTake.scriptHash, scriptLines) && (
        <div role="alert" className="border border-[#B92C14] bg-[#FFF3D6] p-2.5 text-xs font-mono text-[#171A2E]">
          This take is stale: the script changed after it was recorded, so voice and script no longer match. Re-record to the current lines before using it.
        </div>
      )}

      {/* Batch 10: one-sitting readiness + teleprompter */}
      <div className="border border-[#C6CCE4] bg-[#FFFFFF] p-3 space-y-2 text-xs text-[#171A2E]">
        <p className="font-mono text-[11px] text-[#4E5570]">
          One sitting: {GUIDED_COUNTDOWN_SEC}s countdown, then read {readiness.lineCount} line(s) in about{' '}
          {readiness.totalTargetSec}s (about {readiness.estimatedSittingSec}s total). Tap Next line as you
          start each line so drift can be estimated honestly.
        </p>
        {readiness.blockers.map((b) => (
          <p key={b} role="alert" className="font-mono text-[11px] text-[#B92C14]">{b}</p>
        ))}
        {readiness.warnings.map((w) => (
          <p key={w} className="font-mono text-[11px] text-[#454B66]">{w}</p>
        ))}
        {countdownDisplay !== null && (
          <div aria-live="assertive" className="border border-[#B92C14] bg-[#FFF3D6] p-3 text-center">
            <span className="text-3xl font-semibold">{countdownDisplay}</span>
            <span className="block font-mono text-[11px] text-[#454B66]">
              {countdownDisplay === 'Go'
                ? 'Go — read line 1 now.'
                : 'Get ready — recording starts on Go, countdown silence is not recorded.'}
            </span>
          </div>
        )}
        {isRecording && teleprompter.current && (
          <div aria-live="polite" className="space-y-1.5">
            <p className="text-base font-semibold leading-snug">
              {teleprompter.phase === 'pause'
                ? `Pause — silence (${teleprompter.pauseRemainingSec}s), then line ${teleprompter.currentIndex + 2}`
                : teleprompter.phase === 'done'
                ? 'All lines cued — finish the last line, then Stop.'
                : teleprompter.current.line}
            </p>
            <p className="font-mono text-[11px] text-[#4E5570]">
              Line {teleprompter.currentIndex + 1}/{guidedPlan.segments.length} ·{' '}
              {Math.round(teleprompter.overallProgress * 100)}% of planned take ·{' '}
              {teleprompter.remainingSec}s of cues left
              {teleprompter.next ? ` · Next: ${teleprompter.next.line}` : ' · No next line'}
            </p>
            <div
              role="progressbar"
              aria-valuenow={Math.round(teleprompter.overallProgress * 100)}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Guided take progress"
              className="h-2 border border-[#8B93B8] bg-[#E7EAF6]"
            >
              <div
                className="h-full bg-[#B92C14]"
                style={{ width: `${Math.round(teleprompter.overallProgress * 100)}%` }}
              />
            </div>
            <p className="font-mono text-[11px] text-[#454B66]">{drift.guidance}</p>
            {drift.status === 'retake-advised' && (
              <p className="font-mono text-[11px] text-[#B92C14]">{retake.message}</p>
            )}
          </div>
        )}
        {takeAlignmentNote && !isRecording && (
          <p role="status" className="font-mono text-[11px] text-[#454B66]">{takeAlignmentNote}</p>
        )}
      </div>

      {/* Voiceover Script Teleprompter */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-[#171A2E]">Voiceover Script Lines to Read Aloud:</span>
          <span className="font-mono text-[11px] text-[#4E5570]">
            Guided: read the highlighted line, pause in silence, next line (no digits, no captions read aloud)
          </span>
        </div>
        <div className="border border-[#C6CCE4] bg-[#E7EAF6] p-3.5 space-y-2 text-xs leading-relaxed text-[#171A2E] select-text">
          {scriptLines.length > 0 ? (
            guidedPlan.segments.map((seg) => (
              <p key={seg.index} className={seg.index === currentSegment ? 'font-semibold border-l-4 border-[#B92C14] pl-2 bg-[#FFFFFF]' : 'font-medium opacity-70'}>
                {seg.index + 1}. {seg.line} <span className="font-mono text-[11px]">(~{seg.targetDurationSec}s{seg.pauseAfterSec ? `, then ${seg.pauseAfterSec}s silent pause` : ''})</span>
              </p>
            ))
          ) : (
            <p className="text-[#4E5570] italic">No voiceover script lines defined for this reel yet.</p>
          )}
        </div>
      </div>

      {/* Recording Controls & Timer */}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        {isCountingDown ? (
          <button
            type="button"
            onClick={handleCancelCountdown}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold border border-[#8B93B8] bg-[#FFFFFF] text-[#171A2E] cursor-pointer"
          >
            Cancel countdown
          </button>
        ) : !isRecording ? (
          <button
            type="button"
            onClick={handleStartRecording}
            disabled={Boolean(micError) || !readiness.ready}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold bg-[#B92C14] text-[#FFFFFF] border border-[#B92C14] hover:bg-[#8F210E] disabled:opacity-40 disabled:hover:bg-[#B92C14] cursor-pointer"
          >
            <Mic className="w-3.5 h-3.5" />
            {keptTake ? 'Record New Take' : 'Record'}
          </button>
        ) : (
          <button
            type="button"
            onClick={handleStopRecording}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold bg-[#d94141] text-[#171A2E] border border-[#d94141] hover:bg-[#e55454] cursor-pointer"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
            Stop Recording
          </button>
        )}

        {isRecording && guidedPlan.segments.length > 1 && (
          <button
            type="button"
            onClick={() => {
              const nextIndex = Math.min(guidedPlan.segments.length - 1, currentSegment + 1);
              const marks = [...lineMarksRef.current];
              if (marks[0] == null) marks[0] = 0;
              marks[nextIndex] = Math.round(recordingElapsedSec * 100) / 100;
              lineMarksRef.current = marks;
              setLineMarks(marks);
              setManualSegment(nextIndex);
            }}
            className="px-3 py-2 text-xs font-semibold border border-[#8B93B8] bg-[#FFFFFF] text-[#171A2E] cursor-pointer"
          >
            Next line ({currentSegment + 1}/{guidedPlan.segments.length})
          </button>
        )}
        {isRecording && (
          <button
            type="button"
            onClick={handleRestartTake}
            title={retake.message}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-[#8B93B8] bg-[#FFFFFF] text-[#171A2E] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Restart take (retake)
          </button>
        )}
        {/* Live Recording Indicator */}
        {isRecording && (
          <div className="inline-flex items-center gap-2 px-3 py-1.5 border border-[#d94141] bg-[#FDECEA] text-[#d94141] font-mono text-xs">
            <span className="w-2 h-2 rounded-full bg-[#d94141] animate-ping" />
            <span>Recording: {formatTimer(recordingSeconds)}</span>
          </div>
        )}

        {/* Keep Take Button (disabled until a pending take exists) */}
        <button
          type="button"
          onClick={handleKeepTake}
          disabled={!pendingTake || isRecording}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] hover:border-[#B92C14] hover:text-[#B92C14] disabled:opacity-30 disabled:hover:border-[#8B93B8] disabled:hover:text-[#171A2E] cursor-pointer"
        >
          <Check className="w-3.5 h-3.5" />
          Keep Take
        </button>

        {/* Re-record Button */}
        {pendingTake && !isRecording && (
          <button
            type="button"
            onClick={handleRerecord}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] hover:border-[#B92C14] hover:text-[#B92C14] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Re-record
          </button>
        )}

        {/* Delete / Discard Kept Take */}
        {keptTake && !isRecording && (
          <button
            type="button"
            onClick={handleDiscardKeptTake}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-[#8B93B8] bg-[#DDE2F2] text-[#4E5570] hover:text-[#d94141] hover:border-[#d94141] cursor-pointer ml-auto"
            title="Delete kept human take and revert to AI voice fallback"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Discard Kept Take
          </button>
        )}
      </div>

      {/* Audio Playback Element */}
      <div className="space-y-1.5 pt-1">
        <div className="flex items-center justify-between text-xs">
          <span className="text-[#454B66] font-mono">
            {pendingTake
              ? `Preview Unsaved Take (${Math.round(pendingTake.durationSeconds)}s):`
              : keptTake
              ? `Kept Human Voice Take (${Math.round(keptTake.durationSeconds)}s):`
              : 'Playback (disabled until take is recorded):'}
          </span>
          {activeVoiceLabel && (
            <span className="font-mono text-[11px] text-[#B92C14] font-semibold">
              {activeVoiceLabel}
            </span>
          )}
        </div>

        {isTakePlayable && activeTake ? (
          <audio
            controls
            src={activeTake.audioDataUrl}
            className="w-full h-9 border border-[#8B93B8] bg-[#E7EAF6]"
          />
        ) : (
          <div className="border border-[#C6CCE4] bg-[#E7EAF6] p-2 text-xs font-mono text-[#4E5570] flex items-center gap-2">
            <Volume2 className="w-3.5 h-3.5" />
            <span>Audio player disabled — tap Record to capture a human voice take.</span>
          </div>
        )}
      </div>
    </section>
  );
}

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to encode audio blob as data URL'));
      }
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}
