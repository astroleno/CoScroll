import React, { useRef, useCallback, useEffect } from 'react';
import timelineStore from '@/stores/timelineStore';
import { loopCycle, loopDuration, loopPhase, playbackCycle } from '@/utils/loopTimeline';

export type AudioLoadState = {status: 'loading' | 'ready' | 'buffering'} | {status: 'error'; message: string};

interface AudioEngineProps {
  sessionRevision?: number;
  audioElementRef?: React.MutableRefObject<HTMLAudioElement | null>;
  audioSrc: string;
  isPlaying: boolean;
  isReady: boolean;
  currentTime: number;
  loopCount: number; // 添加：外部传入的轮次
  duration: number;
  onTimeUpdate: (currentTime: number, absoluteTime: number) => void;
  onDurationChange: (duration: number) => void;
  onReady: () => void;
  onPlayStateChange: (isPlaying: boolean) => void;
  onLoopComplete: (loopCount: number) => void;
  onStatusChange?: (state: AudioLoadState) => void;
  retrySignal?: number;
  enableWebAudio?: boolean;
  initialTime?: number;
  seekSignal?: number;
  preload?: 'none' | 'metadata' | 'auto';
}

interface AudioState {
  isPlaying: boolean;
  isReady: boolean;
  duration: number;
  currentTime: number;
  loopCount: number;
}

export const AudioEngine: React.FC<AudioEngineProps> = ({
  sessionRevision = 0,
  audioElementRef,
  audioSrc,
  isPlaying: desiredPlayingState,
  isReady,
  currentTime: desiredTime,
  loopCount: desiredLoopCount,
  duration,
  onTimeUpdate,
  onDurationChange,
  onReady,
  onPlayStateChange,
  onLoopComplete,
  onStatusChange,
  retrySignal = 0,
  enableWebAudio = true,
  initialTime = 0,
  seekSignal,
  preload = 'auto'
}) => {
  // Refs
  const audioRef = useRef<HTMLAudioElement>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const lastPlaybackTimeRef = useRef(0);
  const playingIntentRef = useRef(desiredPlayingState);
  const sourceRef = useRef(audioSrc);
  const playGenerationRef = useRef(0);
  const startupRetriesRef = useRef(0);
  const startupRetryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sessionRef = useRef(sessionRevision);
  const transitioningRef = useRef(true);
  const statusRef = useRef<AudioLoadState | null>(null);
  const statusCallbackRef = useRef(onStatusChange);
  statusCallbackRef.current = onStatusChange;
  const lastRetrySignalRef = useRef(retrySignal);
  const retryTargetRef = useRef<number | null>(null);

  const reportStatus = useCallback((next: AudioLoadState) => {
    const previous = statusRef.current;
    if (previous?.status === next.status &&
        (next.status !== 'error' || (previous.status === 'error' && previous.message === next.message))) return;
    statusRef.current = next;
    statusCallbackRef.current?.(next);
  }, []);

  const isCurrentMedia = useCallback((audio: HTMLAudioElement) => audio === audioRef.current &&
    sourceRef.current === audioSrc && sessionRef.current === sessionRevision &&
    audio.getAttribute('src') === audioSrc, [audioSrc, sessionRevision]);

  if (playingIntentRef.current !== desiredPlayingState || sourceRef.current !== audioSrc || sessionRef.current !== sessionRevision) {
    if (sourceRef.current !== audioSrc || sessionRef.current !== sessionRevision) transitioningRef.current = true;
    playGenerationRef.current++;
    playingIntentRef.current = desiredPlayingState;
    sourceRef.current = audioSrc;
    sessionRef.current = sessionRevision;
  }

  // Expose audio element to parent
  useEffect(() => {
    const audio = audioRef.current;
    if (audio && typeof window !== 'undefined') {
      (window as any).__audioElement = audio;
    }
    if (audioElementRef) audioElementRef.current = audio;
    return () => {if (audioElementRef?.current === audio) audioElementRef.current = null;};
  }, [audioElementRef]);

  useEffect(() => {
    const audio = audioRef.current;
    if (audio && audio.getAttribute('src') !== audioSrc) audio.src = audioSrc;
    // Setting src (including React's initial DOM commit) starts native loading.
    // Calling load again here cancels that request and downloads it a second time.
    if (audio) { (window as any).__audioElement = audio; }
    return () => {
      playGenerationRef.current++;
      // React commits the next src before cleaning up the previous effect.
      // Only unload our own recording (unmount or a same-source restart).
      if (audio && audio.getAttribute('src') === audioSrc) {
        audio.pause(); audio.removeAttribute('src'); audio.load();
      }
      if ((window as any).__audioElement === audio) delete (window as any).__audioElement;
    };
  }, [audioSrc, sessionRevision]);

  // State tracking
  const stateRef = useRef<AudioState>({
    isPlaying: false,
    isReady: false,
    duration: 0,
    currentTime: 0,
    loopCount: 0
  });

  useEffect(() => {
    stateRef.current.isPlaying = false;
    stateRef.current.isReady = false;
    stateRef.current.currentTime = 0;
    stateRef.current.loopCount = 0;
    lastPlaybackTimeRef.current = 0;
    timelineStore.pendingAudioSeek = null;
    timelineStore.setAudioTime(0, 0);
    startupRetriesRef.current = 0;
    lastRetrySignalRef.current = retrySignal;
    retryTargetRef.current = null;
    statusRef.current = null;
    reportStatus({status: 'loading'});
    isSeekingRef.current = false;
    pendingSeekRef.current = null;
    lastSeekTimeRef.current = 0;
    if (seekThrottleTimeoutRef.current) clearTimeout(seekThrottleTimeoutRef.current);
    seekThrottleTimeoutRef.current = null;
    return () => {
      playGenerationRef.current++;
      if (startupRetryTimerRef.current) clearTimeout(startupRetryTimerRef.current);
      startupRetryTimerRef.current = null;
    };
  }, [audioSrc, sessionRevision, reportStatus]);

  // Seek management
  const isSeekingRef = useRef(false);
  const pendingSeekRef = useRef<number | null>(null);
  const lastSeekTimeRef = useRef(0);
  const seekThrottleTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastAppliedSeekSignalRef = useRef(seekSignal);

  const sampleNativeClock = useCallback(() => {
    const audio = audioRef.current;
    const base = loopDuration(duration || audio?.duration || 1);
    if (timelineStore.pendingAudioSeek !== null) {
      return {display: timelineStore.audioDisplayTime, absolute: timelineStore.pendingAudioSeek};
    }
    if (!audio || !stateRef.current.isReady || isSeekingRef.current) {
      return {display: stateRef.current.currentTime,
        absolute: stateRef.current.loopCount * base + stateRef.current.currentTime};
    }
    const display = audio.currentTime;
    const previousCycle = stateRef.current.loopCount;
    const cycle = playbackCycle(lastPlaybackTimeRef.current, display, previousCycle, base);
    lastPlaybackTimeRef.current = display;
    stateRef.current.currentTime = display;
    stateRef.current.loopCount = cycle;
    const absolute = cycle * base + display;
    timelineStore.setAudioTime(display, absolute);
    if (cycle !== previousCycle) onLoopComplete(cycle);
    return {display, absolute};
  }, [duration, onLoopComplete]);

  useEffect(() => timelineStore.registerAudioClock(sampleNativeClock), [sampleNativeClock, sessionRevision]);

  // Audio context management
  const initAudioContext = useCallback(() => {
    if (!enableWebAudio || audioContextRef.current) return;

    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      audioContextRef.current = new AudioContextClass();
      gainNodeRef.current = audioContextRef.current.createGain();

      if (audioRef.current) {
        sourceNodeRef.current = audioContextRef.current.createMediaElementSource(audioRef.current);
        sourceNodeRef.current.connect(gainNodeRef.current);
        gainNodeRef.current.connect(audioContextRef.current.destination);

        // Set initial gain to prevent clipping
        gainNodeRef.current.gain.value = 0.8;
      }
    } catch (error) {
      console.error('[AudioEngine] Failed to initialize Web Audio API:', error);
    }
  }, [enableWebAudio]);

  // Resume audio context on user interaction
  const resumeAudioContext = useCallback(async () => {
    if (audioContextRef.current && audioContextRef.current.state === 'suspended') {
      try {
        await audioContextRef.current.resume();
      } catch (error) {
        console.error('[AudioEngine] Failed to resume audio context:', error);
      }
    }
  }, []);

  // Handle seek operations with throttling
  const performSeek = useCallback((time: number) => {
    // An old throttled request must never acknowledge a newer command.
    if (timelineStore.pendingAudioSeek !== null && timelineStore.pendingAudioSeek !== time) return;
    const now = Date.now();
    const timeSinceLastSeek = now - lastSeekTimeRef.current;

    // Throttle seeks to prevent stuttering (minimum 100ms between seeks)
    if (timeSinceLastSeek < 100) {
      pendingSeekRef.current = time;
      if (seekThrottleTimeoutRef.current) {
        clearTimeout(seekThrottleTimeoutRef.current);
      }
      seekThrottleTimeoutRef.current = setTimeout(() => {
        const pending = pendingSeekRef.current;
        pendingSeekRef.current = null;
        seekThrottleTimeoutRef.current = null;
        if (pending !== null) performSeek(pending);
      }, 100 - timeSinceLastSeek);
      return;
    }

    // An immediately applied target supersedes any older queued seek.
    if (seekThrottleTimeoutRef.current) clearTimeout(seekThrottleTimeoutRef.current);
    seekThrottleTimeoutRef.current = null;
    pendingSeekRef.current = null;

    const audio = audioRef.current;
    if (!audio) return;

    isSeekingRef.current = true;
    lastSeekTimeRef.current = now;

    const base = loopDuration(duration || audio.duration || 1);
    const displayTime = loopPhase(time, base);
    const loopIndex = loopCycle(time, base);

    console.log('[AudioEngine] performSeek', {
      time,
      displayTime,
      currentLoopCount: stateRef.current.loopCount,
      targetLoopIndex: loopIndex
    });

    try {
      audio.currentTime = displayTime;
      stateRef.current.currentTime = displayTime;
      stateRef.current.loopCount = loopIndex;
      lastPlaybackTimeRef.current = displayTime;
      timelineStore.acknowledgeAudioSeek(displayTime, time);

      // Notify parent of time change (使用当前的 loopCount)
      const absoluteTime = loopIndex * base + displayTime;
      onTimeUpdate(displayTime, absoluteTime);

      // Native seeked releases the clock; no delayed callback from an older
      // request can clear a newer seek's protection.
      if (!audio.seeking) isSeekingRef.current = false;
    } catch (error) {
      console.error('[AudioEngine] Seek failed:', error);
      isSeekingRef.current = false;
    }
  }, [duration, onTimeUpdate]);

  const cancelAnimationLoop = useCallback(() => {
    if (!enableWebAudio) {
      animationFrameRef.current = null;
      return;
    }

    if (animationFrameRef.current !== null) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
  }, [enableWebAudio]);

  const animationStep = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !stateRef.current.isPlaying) {
      animationFrameRef.current = null;
      return;
    }

    const sample = sampleNativeClock();
    onTimeUpdate(sample.display, sample.absolute);

    animationFrameRef.current = requestAnimationFrame(animationStep);
  }, [sampleNativeClock, onTimeUpdate]);

  const startAnimationLoop = useCallback(() => {
    if (!enableWebAudio) {
      return;
    }
    if (animationFrameRef.current !== null) return;
    animationFrameRef.current = requestAnimationFrame(animationStep);
  }, [animationStep, enableWebAudio]);

  // Buffering is reported by native waiting/playing events, not buffer estimates.
  const handleTimeUpdate = useCallback((event: React.SyntheticEvent<HTMLAudioElement>) => {
    const audio = event.currentTarget;
    if (!isCurrentMedia(audio) || isSeekingRef.current || transitioningRef.current) return;

    const sample = sampleNativeClock();
    const newTime = sample.display;

    stateRef.current.currentTime = newTime;

    if (animationFrameRef.current === null) {
      onTimeUpdate(newTime, sample.absolute);
    }
  }, [sampleNativeClock, onTimeUpdate, isCurrentMedia]);

  // Handle audio metadata loaded
  const handleLoadedMetadata = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !isCurrentMedia(audio) || audio.error || audio.readyState < 1) return;

    const realDuration = Math.max(1, audio.duration);
    stateRef.current.duration = realDuration;
    onDurationChange(realDuration);
    lastPlaybackTimeRef.current = audio.currentTime || 0;

    // Apply initial seek if specified
    const target = timelineStore.pendingAudioSeek ?? retryTargetRef.current;
    if (target !== null) {
      retryTargetRef.current = null;
      performSeek(target);
    } else if (initialTime > 0) {
      performSeek(initialTime);
    }
  }, [initialTime, onDurationChange, performSeek, isCurrentMedia]);

  // Handle audio ready to play
  const handleCanPlay = useCallback(() => {
    const readyAudio = audioRef.current;
    if (!readyAudio || !isCurrentMedia(readyAudio) || readyAudio.error || readyAudio.readyState < 3) return;
    transitioningRef.current = false;
    if (startupRetryTimerRef.current) {
      clearTimeout(startupRetryTimerRef.current);
      startupRetryTimerRef.current = null;
    }
    if (!stateRef.current.isReady) {
      stateRef.current.isReady = true;
      onReady();
    }
    if (timelineStore.pendingAudioSeek !== null) performSeek(timelineStore.pendingAudioSeek);
    reportStatus({status: 'ready'});

      if (playingIntentRef.current) {
        const audio = audioRef.current;
        if (!audio) return;

        initAudioContext();
        resumeAudioContext();

        const generation = playGenerationRef.current;
        const playPromise = audio.play();
        if (playPromise !== undefined) {
          playPromise
            .then(() => {
              if (generation !== playGenerationRef.current || !playingIntentRef.current || audio !== audioRef.current || audio.paused) return;
              stateRef.current.isPlaying = true;
              onPlayStateChange(true);
            })
            .catch(error => {
              if (generation !== playGenerationRef.current || !playingIntentRef.current || audio !== audioRef.current) return;
              console.error('[AudioEngine] Play on ready failed:', error);
              stateRef.current.isPlaying = false;
              onPlayStateChange(false);
            });
        }
      }
  }, [initAudioContext, resumeAudioContext, onPlayStateChange, onReady, isCurrentMedia, performSeek, reportStatus]);

  useEffect(() => {
    if (lastRetrySignalRef.current === retrySignal) return;
    lastRetrySignalRef.current = retrySignal;
    const audio = audioRef.current;
    if (!audio || !isCurrentMedia(audio)) return;
    const base = loopDuration(duration || audio.duration || 1);
    const target = timelineStore.pendingAudioSeek ?? desiredLoopCount * base + desiredTime;
    retryTargetRef.current = target;
    timelineStore.requestAudioTime(loopPhase(target, base), target);
    stateRef.current.isReady = stateRef.current.isPlaying = false;
    transitioningRef.current = true;
    playingIntentRef.current = false;
    playGenerationRef.current++;
    startupRetriesRef.current = 0;
    if (startupRetryTimerRef.current) clearTimeout(startupRetryTimerRef.current);
    startupRetryTimerRef.current = null;
    if (seekThrottleTimeoutRef.current) clearTimeout(seekThrottleTimeoutRef.current);
    seekThrottleTimeoutRef.current = null;
    pendingSeekRef.current = null;
    lastSeekTimeRef.current = 0;
    isSeekingRef.current = false;
    audio.pause();
    cancelAnimationLoop();
    reportStatus({status: 'loading'});
    audio.load();
  }, [retrySignal, audioSrc, sessionRevision, isCurrentMedia, reportStatus, cancelAnimationLoop, duration, desiredLoopCount, desiredTime]);

  const handleWaiting = useCallback((event: React.SyntheticEvent<HTMLAudioElement>) => {
    const audio = event.currentTarget;
    if (!isCurrentMedia(audio) || audio.error || !playingIntentRef.current || audio.readyState >= 3) return;
    reportStatus({status: stateRef.current.isReady ? 'buffering' : 'loading'});
  }, [isCurrentMedia, reportStatus]);

  // Sync with desired playing state
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    // Pause also cancels a pending play(), before its native play event arrives.
    if (!desiredPlayingState) {
      audio.pause();
      if (statusRef.current?.status === 'buffering') reportStatus({status: 'ready'});
      if (stateRef.current.isPlaying) {
        stateRef.current.isPlaying = false;
        onPlayStateChange(false);
      }
      return;
    }
    if (!stateRef.current.isReady) return;

    // Initialize audio context on first play
      if (desiredPlayingState && !stateRef.current.isPlaying) {
        initAudioContext();
        resumeAudioContext();
      }

    const currentState = stateRef.current.isPlaying;

    if (desiredPlayingState && !currentState) {
      const generation = playGenerationRef.current;
      const playPromise = audio.play();

      if (playPromise !== undefined) {
        playPromise
          .then(() => {
            if (generation !== playGenerationRef.current || !playingIntentRef.current || audio !== audioRef.current || audio.paused) return;
            stateRef.current.isPlaying = true;
            onPlayStateChange(true);
          })
          .catch(error => {
            if (generation !== playGenerationRef.current || !playingIntentRef.current || audio !== audioRef.current) return;
            console.error('[AudioEngine] Play failed:', error);
            stateRef.current.isPlaying = false;
            onPlayStateChange(false);
          });
      }
    }
  }, [desiredPlayingState, initAudioContext, resumeAudioContext, onPlayStateChange, reportStatus]);

  const handleAudioError = useCallback((event: React.SyntheticEvent<HTMLAudioElement>) => {
    const audio = event.currentTarget;
    if (!isCurrentMedia(audio) || !audio.error || statusRef.current?.status === 'error') return;
    if (startupRetryTimerRef.current) return;
    // Retry only startup failures. Never restart a track that has already played.
    if (!stateRef.current.isReady && startupRetriesRef.current < 2) {
      const attempt = ++startupRetriesRef.current;
      console.warn(`[AudioEngine] Initial audio request failed; retry ${attempt}/2`);
      startupRetryTimerRef.current = setTimeout(() => {
        startupRetryTimerRef.current = null;
        if (!isCurrentMedia(audio) || stateRef.current.isReady) return;
        playGenerationRef.current++;
        audio.load();
      }, attempt * 1000);
      return;
    }
    // Keep the signed timeline fixed even if load() resets the native clock.
    const base = loopDuration(duration || audio.duration || 1);
    const target = timelineStore.pendingAudioSeek ?? stateRef.current.loopCount * base + stateRef.current.currentTime;
    timelineStore.requestAudioTime(loopPhase(target, base), target);
    stateRef.current.isReady = stateRef.current.isPlaying = false;
    transitioningRef.current = true;
    playingIntentRef.current = false;
    playGenerationRef.current++;
    if (seekThrottleTimeoutRef.current) clearTimeout(seekThrottleTimeoutRef.current);
    seekThrottleTimeoutRef.current = null;
    pendingSeekRef.current = null;
    audio.pause();
    cancelAnimationLoop();
    onPlayStateChange(false);
    const message = audio.error.code === 3 ? '录音无法解码，请重试或切换经文。'
      : audio.error.code === 4 ? '录音暂时无法播放，请重试或切换经文。'
      : '录音加载失败，请检查网络后重试。';
    reportStatus({status: 'error', message});
  }, [isCurrentMedia, duration, cancelAnimationLoop, onPlayStateChange, reportStatus]);

  // Sync external loopCount to internal state
  useEffect(() => {
    if (seekSignal !== undefined && seekSignal === lastAppliedSeekSignalRef.current) return;
    if (stateRef.current.loopCount !== desiredLoopCount) {
      console.log('[AudioEngine] 外部同步 loopCount', {
        old: stateRef.current.loopCount,
        new: desiredLoopCount
      });
      stateRef.current.loopCount = desiredLoopCount;
    }
  }, [desiredLoopCount, seekSignal]);

  // Sync with desired time position
  useEffect(() => {
    if (!stateRef.current.isReady) return;

    const base = Math.max(1, duration || audioRef.current?.duration || 1);
    // Keep the original absolute command. Reconstructing it from phase/cycle
    // can change a fractional second by an ULP and fail latest-command checks.
    const targetTime = timelineStore.pendingAudioSeek ?? desiredLoopCount * base + desiredTime;
    if (seekSignal !== undefined && seekSignal !== lastAppliedSeekSignalRef.current) {
      lastAppliedSeekSignalRef.current = seekSignal;
      performSeek(targetTime);
      return;
    }
    // With command revisions the remaining props are UI observations. An old
    // phase paired with a just-completed cycle must never seek to the old tail.
    // Legacy callers without revisions retain forward position synchronization.
    if (seekSignal !== undefined) return;
    if (isSeekingRef.current) return;

    const currentTime = stateRef.current.currentTime;

    // Only seek if the difference is significant (more than 100ms)
    const diff = desiredTime - currentTime;
    if (Math.abs(diff) > 0.1) {
      const shouldSeek = diff > 0;
      if (shouldSeek) {
        performSeek(targetTime);
      }
    }
  }, [desiredTime, desiredLoopCount, duration, isReady, seekSignal, performSeek]);

  // Cleanup
  useEffect(() => {
    return () => {
      if (seekThrottleTimeoutRef.current) {
        clearTimeout(seekThrottleTimeoutRef.current);
      }

      if (audioContextRef.current) {
        audioContextRef.current.close();
      }

      cancelAnimationLoop();
    };
  }, [cancelAnimationLoop]);

  return (
    <audio
      ref={audioRef}
      src={audioSrc}
      onTimeUpdate={handleTimeUpdate}
      onSeeked={(event) => {
        if (!isCurrentMedia(event.currentTarget) || event.currentTarget.error) return;
        isSeekingRef.current = false; sampleNativeClock();
      }}
      onLoadedMetadata={handleLoadedMetadata}
      onCanPlay={handleCanPlay}
      onWaiting={handleWaiting}
      onStalled={handleWaiting}
      onPlaying={(event) => {
        if (!isCurrentMedia(event.currentTarget) || event.currentTarget.error) return;
        if (!playingIntentRef.current) { event.currentTarget.pause(); return; }
        reportStatus({status: 'ready'});
      }}
      onPlay={(event) => {
        if (!isCurrentMedia(event.currentTarget) || event.currentTarget.error) return;
        if (!playingIntentRef.current) {
          event.currentTarget.pause();
          return;
        }
        if (event.currentTarget.paused || event.currentTarget.readyState < 2) return;
        transitioningRef.current = false;
        stateRef.current.isPlaying = true;
      onPlayStateChange(true);
      startAnimationLoop();
      }}
      onPause={(event) => {
        if (!isCurrentMedia(event.currentTarget)) return;
        if (!event.currentTarget.paused || (playingIntentRef.current && transitioningRef.current)) return;
        // A system interruption can pause playback while play() is unresolved.
        // Cancel its intent before another native canplay races the React update.
        playingIntentRef.current = false;
        playGenerationRef.current++;
        stateRef.current.isPlaying = false;
        onPlayStateChange(false);
        cancelAnimationLoop();
      }}
      onError={handleAudioError}
      preload={preload}
      playsInline
      webkit-playsinline="true"
      controls={false}
      crossOrigin="anonymous"
      loop
    />
  );
};

export default AudioEngine;
