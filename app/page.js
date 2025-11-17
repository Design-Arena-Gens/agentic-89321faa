'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

const DURATION_SECONDS = 15;
const TEMPO = 96;

function scheduleKick(ctx, time, registry) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(75, time);
  osc.frequency.exponentialRampToValueAtTime(38, time + 0.18);
  gain.gain.setValueAtTime(0.9, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.32);
  osc.connect(gain).connect(ctx.destination);
  registry(osc);
  osc.start(time);
  osc.stop(time + 0.5);
}

function scheduleSnare(ctx, time, registry) {
  const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 0.35, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }

  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuffer;
  const bandpass = ctx.createBiquadFilter();
  bandpass.type = 'bandpass';
  bandpass.frequency.setValueAtTime(1700, time);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.35, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.18);
  noise.connect(bandpass).connect(gain).connect(ctx.destination);
  registry(noise);
  noise.start(time);
  noise.stop(time + 0.35);
}

function scheduleHat(ctx, time, registry) {
  const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 0.2, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }
  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuffer;
  const highpass = ctx.createBiquadFilter();
  highpass.type = 'highpass';
  highpass.frequency.setValueAtTime(5000, time);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.18, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.1);
  noise.connect(highpass).connect(gain).connect(ctx.destination);
  registry(noise);
  noise.start(time);
  noise.stop(time + 0.2);
}

function scheduleBassBed(ctx, time, registry) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(110, time);
  osc.frequency.linearRampToValueAtTime(98, time + DURATION_SECONDS);
  gain.gain.setValueAtTime(0.05, time);
  gain.gain.linearRampToValueAtTime(0.12, time + 4.5);
  gain.gain.linearRampToValueAtTime(0.02, time + DURATION_SECONDS);
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(600, time);
  filter.frequency.linearRampToValueAtTime(320, time + DURATION_SECONDS);
  osc.connect(filter).connect(gain).connect(ctx.destination);
  registry(osc);
  osc.start(time);
  osc.stop(time + DURATION_SECONDS + 0.4);
}

function scheduleSpark(ctx, time, registry) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(640, time);
  osc.frequency.exponentialRampToValueAtTime(220, time + 0.26);
  gain.gain.setValueAtTime(0.22, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.26);
  osc.connect(gain).connect(ctx.destination);
  registry(osc);
  osc.start(time);
  osc.stop(time + 0.32);
}

function useIndustrialSequence(isArmed) {
  const contextRef = useRef(null);
  const sourcesRef = useRef([]);

  const registry = (node) => {
    if (!node) return;
    sourcesRef.current.push(node);
    if ('onended' in node) {
      node.onended = () => {
        sourcesRef.current = sourcesRef.current.filter((n) => n !== node);
      };
    }
  };

  useEffect(() => {
    return () => {
      sourcesRef.current.forEach((node) => {
        try {
          if (typeof node.stop === 'function') {
            node.stop();
          }
        } catch (err) {
          // ignored - node may already be stopped
        }
      });
      if (contextRef.current) {
        contextRef.current.close().catch(() => {});
      }
    };
  }, []);

  const trigger = async () => {
    if (isArmed === false) {
      return { ctx: null, startedAt: 0 };
    }

    let ctx = contextRef.current;
    if (!ctx) {
      const AudioContextImpl = window.AudioContext || window.webkitAudioContext;
      ctx = new AudioContextImpl({ latencyHint: 'interactive' });
      contextRef.current = ctx;
    }

    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    const startTime = ctx.currentTime + 0.1;
    const beat = 60 / TEMPO;
    const totalBeats = Math.ceil(DURATION_SECONDS / beat);

    scheduleBassBed(ctx, startTime, registry);

    for (let i = 0; i < totalBeats; i += 1) {
      const beatTime = startTime + i * beat;
      scheduleKick(ctx, beatTime, registry);
      scheduleHat(ctx, beatTime, registry);
      scheduleHat(ctx, beatTime + beat / 2, registry);
      if (i % 2 === 1) {
        scheduleSnare(ctx, beatTime, registry);
      }
      if (i % 4 === 0) {
        scheduleSpark(ctx, beatTime + beat * 0.75, registry);
      }
    }

    return { ctx, startedAt: startTime };
  };

  return trigger;
}

export default function Page() {
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [hasLaunched, setHasLaunched] = useState(false);

  const triggerSequence = useIndustrialSequence(true);
  const rafRef = useRef(null);

  useEffect(() => {
    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const handleActivate = async () => {
    if (isPlaying) {
      return;
    }
    setIsPlaying(true);
    setHasLaunched(true);
    setProgress(0);
    const { ctx, startedAt } = await triggerSequence();

    const start = performance.now();

    const update = () => {
      const elapsedMs = performance.now() - start;
      const nextProgress = Math.min(1, elapsedMs / (DURATION_SECONDS * 1000));
      setProgress(nextProgress);
      if (elapsedMs < DURATION_SECONDS * 1000) {
        rafRef.current = requestAnimationFrame(update);
      } else {
        setIsPlaying(false);
      }
    };

    rafRef.current = requestAnimationFrame(update);

    if (ctx && startedAt) {
      const remaining = Math.max(0, DURATION_SECONDS - (ctx.currentTime - startedAt));
      window.setTimeout(() => {
        setIsPlaying(false);
        setProgress(1);
      }, remaining * 1000 + 120);
    }
  };

  const columns = useMemo(() => Array.from({ length: 6 }, (_, index) => index), []);
  const levels = useMemo(() => Array.from({ length: 9 }, (_, index) => index), []);

  return (
    <main className="scene" style={{ '--progress': progress }}>
      <div className="logo-shell">
        <div className="scaffold-grid">
          <div className="scaffold-columns">
            {columns.map((column) => (
              <div
                key={`column-${column}`}
                className="scaffold-column"
                style={{ '--col-index': column }}
              >
                {levels.map((level) => (
                  <span
                    key={`beam-${column}-${level}`}
                    className="scaffold-beam"
                    style={{ '--col-index': column, '--level-index': level }}
                  />
                ))}
              </div>
            ))}
          </div>
          <div className="brace-layer">
            {columns.slice(0, -1).map((brace, idx) => (
              <div key={`brace-${brace}`} className="brace" style={{ '--brace-index': idx }} />
            ))}
          </div>
          <div className="logo-core">
            <span className="logo-symbol">TS</span>
            <span className="logo-caption">Tehran Scaffold</span>
          </div>
        </div>
      </div>

      <div className="timeline">
        <div className="timeline__progress" style={{ '--progress': progress }} />
      </div>

      <div className="control-panel">
        <button className="trigger-button" onClick={handleActivate} disabled={isPlaying}>
          {hasLaunched ? (isPlaying ? 'Running Sequence' : 'Replay Sequence') : 'Launch Sequence'}
        </button>
        <div className="status-indicator">
          <span className="status-dot" />
          {isPlaying ? 'SYNTH ENGINE ACTIVE' : hasLaunched ? 'STANDBY MODE' : 'READY'}
        </div>
        <p>TEHRAN // STRUCTURAL MOTION</p>
      </div>
    </main>
  );
}
