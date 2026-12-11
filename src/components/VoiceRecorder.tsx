import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Check, Mic, MicOff, Play, RotateCcw, Square, Trash2, Volume2 } from 'lucide-react';
import {
  type HumanVoiceTake,
  MIC_UNAVAILABLE_MESSAGE,
  checkMicSupport,
  formatHumanVoiceStatus,
  isValidHumanVoiceTake,
  loadHumanVoiceTake,
  mapMicError,
  removeHumanVoiceTake,
  saveHumanVoiceTake,
} from '../lib/humanVoice';

interface VoiceRecorderProps {
  projectId: string;
  scriptLines: string[];
  initialTake?: HumanVoiceTake | null;
  onTakeChange: (take: HumanVoiceTake | null) => void;
  activeVoiceLabel?: string;
}

export function VoiceRecorder({
  projectId,
  scriptLines,
  initialTake,
  onTakeChange,
  activeVoiceLabel,
}: VoiceRecorderProps) {
  const [keptTake, setKeptTake] = useState<HumanVoiceTake | null>(() => {
    if (isValidHumanVoiceTake(initialTake)) return initialTake;
    return loadHumanVoiceTake(projectId);
  });

  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [pendingTake, setPendingTake] = useState<HumanVoiceTake | null>(null);
  const [micError, setMicError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const streamRef = useRef<MediaStream | null>(null);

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
            setStatusNotice(`Take recorded (${Math.round(take.durationSeconds)}s). Play back below, then click "Keep Take".`);
          } else {
            setMicError('Recording was empty. Please check your mic and try again.');
          }
        } catch {
          setMicError('Failed to process recorded audio. Using AI voice instead.');
        }

        // Clean up tracks
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((t) => t.stop());
          streamRef.current = null;
        }
      };

      recorder.start(250);
      setIsRecording(true);
      startTimeRef.current = Date.now();
      setRecordingSeconds(0);

      timerRef.current = window.setInterval(() => {
        setRecordingSeconds(Math.floor((Date.now() - startTimeRef.current) / 1000));
      }, 250);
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

  function handleKeepTake() {
    if (!pendingTake || !isValidHumanVoiceTake(pendingTake)) return;
    const ok = saveHumanVoiceTake(projectId, pendingTake);
    if (ok) {
      setKeptTake(pendingTake);
      setPendingTake(null);
      setStatusNotice(`Saved human take (${Math.round(pendingTake.durationSeconds)}s) for this project. Pipeline now uses human voice.`);
      onTakeChange(pendingTake);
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

  const activeTake = pendingTake || keptTake;
  const isTakePlayable = Boolean(activeTake && isValidHumanVoiceTake(activeTake));

  return (
    <section className="border border-[#E8DCC8] p-4 bg-[#FFFEFA] space-y-4">
      {/* Header & Status Indicator */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E8DCC8] pb-3">
        <div className="flex items-center gap-2">
          <Mic className={`w-4 h-4 ${keptTake ? 'text-[#B92C14]' : 'text-[#655C50]'}`} />
          <h3 className="text-sm font-semibold text-[#1A1611]">
            Record Your Voice (Pipeline Step · Human Voice Track)
          </h3>
        </div>
        <div className="flex items-center gap-2 text-xs font-mono">
          <span
            className={`px-2 py-0.5 border ${
              keptTake
                ? 'border-[#B92C14] text-[#B92C14] bg-[#FFF3D6]'
                : 'border-[#A99B84] text-[#655C50] bg-[#FFF6E9]'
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
          className="border border-[#B92C14] bg-[#F7ECD9] p-3 text-xs font-mono text-[#1A1611] flex items-start gap-2.5"
        >
          <AlertTriangle className="w-4 h-4 text-[#B92C14] shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="font-semibold text-[#B92C14]">{MIC_UNAVAILABLE_MESSAGE}</p>
            <p className="text-[#5C554B]">
              Microphone access was denied, not found, or unsupported in this browser. The pipeline continues seamlessly with AI voiceover.
            </p>
          </div>
        </div>
      )}

      {/* Status Notice */}
      {statusNotice && (
        <div role="status" className="border border-[#A99B84] bg-[#F7ECD9] p-2.5 text-xs font-mono text-[#1A1611] flex items-center gap-2">
          <Check className="w-3.5 h-3.5 text-[#B92C14] shrink-0" />
          <span>{statusNotice}</span>
        </div>
      )}

      {/* Voiceover Script Teleprompter */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-[#1A1611]">Voiceover Script Lines to Read Aloud:</span>
          <span className="font-mono text-[11px] text-[#655C50]">
            Script only (no digits, no captions read aloud)
          </span>
        </div>
        <div className="border border-[#E8DCC8] bg-[#FFF6E9] p-3.5 space-y-2 text-xs leading-relaxed text-[#1A1611] select-text">
          {scriptLines.length > 0 ? (
            scriptLines.map((line, idx) => (
              <p key={idx} className="font-medium">
                {line}
              </p>
            ))
          ) : (
            <p className="text-[#655C50] italic">No voiceover script lines defined for this reel yet.</p>
          )}
        </div>
      </div>

      {/* Recording Controls & Timer */}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        {!isRecording ? (
          <button
            type="button"
            onClick={handleStartRecording}
            disabled={Boolean(micError)}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold bg-[#B92C14] text-[#FFFEFA] border border-[#B92C14] hover:bg-[#8F210E] disabled:opacity-40 disabled:hover:bg-[#B92C14] cursor-pointer"
          >
            <Mic className="w-3.5 h-3.5" />
            {keptTake ? 'Record New Take' : 'Record'}
          </button>
        ) : (
          <button
            type="button"
            onClick={handleStopRecording}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold bg-[#d94141] text-[#1A1611] border border-[#d94141] hover:bg-[#e55454] cursor-pointer"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
            Stop Recording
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
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-[#A99B84] bg-[#F7ECD9] text-[#1A1611] hover:border-[#B92C14] hover:text-[#B92C14] disabled:opacity-30 disabled:hover:border-[#A99B84] disabled:hover:text-[#1A1611] cursor-pointer"
        >
          <Check className="w-3.5 h-3.5" />
          Keep Take
        </button>

        {/* Re-record Button */}
        {pendingTake && !isRecording && (
          <button
            type="button"
            onClick={handleRerecord}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-[#A99B84] bg-[#F7ECD9] text-[#1A1611] hover:border-[#B92C14] hover:text-[#B92C14] cursor-pointer"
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
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-[#A99B84] bg-[#F7ECD9] text-[#655C50] hover:text-[#d94141] hover:border-[#d94141] cursor-pointer ml-auto"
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
          <span className="text-[#5C554B] font-mono">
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
            className="w-full h-9 border border-[#A99B84] bg-[#FFF6E9]"
          />
        ) : (
          <div className="border border-[#E8DCC8] bg-[#FFF6E9] p-2 text-xs font-mono text-[#655C50] flex items-center gap-2">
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
