/**
 * Sound for the lucky draw and the podium on the projector: a soft tick for
 * each name in the spin, a short fanfare for the winner, and a drum roll and
 * hit for the podium. Mostly made with the browser's own synthesiser; the drum
 * roll and hit use the two small recordings in public/sounds when they load.
 *
 * Browsers only allow sound after someone has clicked or pressed a key on the
 * page. SoundUnlock listens for that first touch; until then everything here
 * is silent, and the draw shows a small hint.
 */
type Ctx = AudioContext;

let context: Ctx | null = null;
const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((listener) => listener());
}

export function soundReady(): boolean {
  return context?.state === 'running';
}

export function subscribeSound(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Call from a click or key press. Safe to call many times. */
export function unlockSound(): void {
  try {
    if (!context) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      context = new Ctor();
      context.onstatechange = notify;
    }
    void context.resume().then(notify, () => undefined);
    void loadRecordings();
  } catch {
    // No sound on this machine: the draw works the same without it.
  }
}

function tone(freq: number, at: number, length: number, volume: number, type: OscillatorType) {
  if (!context || context.state !== 'running') return;
  const start = context.currentTime + at;
  const osc = context.createOscillator();
  const gain = context.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  // A quick rise and a smooth fade, so nothing clicks.
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(volume, start + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  osc.connect(gain).connect(context.destination);
  osc.start(start);
  osc.stop(start + length + 0.02);
}

/** One name going past in the spin. */
export function playTick(): void {
  tone(1400, 0, 0.04, 0.05, 'square');
}

/** The winner: a rising arpeggio and a held chord. */
export function playFanfare(): void {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, i) => tone(freq, i * 0.11, 0.25, 0.09, 'triangle'));
  [523.25, 659.25, 783.99].forEach((freq) => tone(freq, 0.5, 1.2, 0.06, 'triangle'));
}

/* ---------------------------------------------------------- drum and impact */

let noise: AudioBuffer | null = null;

function noiseBuffer(): AudioBuffer | null {
  if (!context) return null;
  if (!noise) {
    noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  return noise;
}

/** A burst of filtered noise: a snare hit, a cymbal, or a rising whoosh. */
function burst(
  at: number,
  length: number,
  volume: number,
  filter: { type: BiquadFilterType; from: number; to?: number },
) {
  if (!context || context.state !== 'running') return;
  const buffer = noiseBuffer();
  if (!buffer) return;
  const start = context.currentTime + at;
  const source = context.createBufferSource();
  source.buffer = buffer;
  const biquad = context.createBiquadFilter();
  biquad.type = filter.type;
  biquad.frequency.setValueAtTime(filter.from, start);
  if (filter.to) biquad.frequency.exponentialRampToValueAtTime(filter.to, start + length);
  const gain = context.createGain();
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(volume, start + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  source.connect(biquad).connect(gain).connect(context.destination);
  source.start(start, Math.random());
  source.stop(start + length + 0.02);
}

/** A low drum: a sine that drops in pitch. */
function thump(at: number, volume: number, from = 140, to = 45, length = 0.35) {
  if (!context || context.state !== 'running') return;
  const start = context.currentTime + at;
  const osc = context.createOscillator();
  const gain = context.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(from, start);
  osc.frequency.exponentialRampToValueAtTime(to, start + length);
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  osc.connect(gain).connect(context.destination);
  osc.start(start);
  osc.stop(start + length + 0.02);
}

/**
 * A snare roll that speeds up and gets louder over `seconds`, with a rising
 * whoosh under it. The longer it is, the more it builds (the winner's is long).
 */
export function playDrumRoll(seconds: number, big = false): void {
  if (drumRoll && context && context.state === 'running') {
    playRecordedRoll(drumRoll, seconds, big);
    return;
  }
  const hits = Math.round(seconds * 16);
  for (let i = 0; i < hits; i++) {
    const t = i / hits; // 0 to 1 along the roll
    // Faster and louder as it goes: hits bunch up towards the end.
    const at = seconds * (1 - Math.pow(1 - t, 1.6));
    burst(at, 0.07, 0.04 + t * (big ? 0.16 : 0.1), { type: 'bandpass', from: 1900 + t * 600 });
    if (i % 4 === 0) thump(at, 0.05 + t * 0.06, 110, 70, 0.12);
  }
  burst(0, seconds, big ? 0.07 : 0.04, { type: 'highpass', from: 400, to: 6000 });
}

/**
 * The recorded drum roll and cymbal hit, from public/sounds. Loaded once after
 * the first click. If a file is missing or will not play, the synthesised
 * sound plays instead, so the reveal always has sound.
 */
let drumRoll: AudioBuffer | null = null;
let drumHit: AudioBuffer | null = null;
let recordingsTried = false;

async function loadBuffer(url: string): Promise<AudioBuffer | null> {
  if (!context) return null;
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    return await context.decodeAudioData(await response.arrayBuffer());
  } catch {
    return null;
  }
}

async function loadRecordings(): Promise<void> {
  if (recordingsTried || !context) return;
  recordingsTried = true;
  [drumRoll, drumHit] = await Promise.all([
    loadBuffer('/sounds/drum-roll.mp3'),
    loadBuffer('/sounds/drum-hit.mp3'),
  ]);
}

/** Plays part of a recording now: from `offset`, for `length` seconds, fading out at the end. */
function playClip(buffer: AudioBuffer, offset: number, length: number, volume: number): void {
  if (!context) return;
  const start = context.currentTime;
  const source = context.createBufferSource();
  const gain = context.createGain();
  source.buffer = buffer;
  // A short rise and fall, so cutting into the middle never clicks.
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(volume, start + 0.05);
  gain.gain.setValueAtTime(volume, start + Math.max(0.05, length - 0.2));
  gain.gain.linearRampToValueAtTime(0.0001, start + length);
  source.connect(gain).connect(context.destination);
  source.start(start, offset, length + 0.05);
}

/** The roll builds to its loudest at the end, so a short roll is its last few seconds. */
function playRecordedRoll(buffer: AudioBuffer, seconds: number, big: boolean): void {
  const length = Math.min(seconds, buffer.duration);
  playClip(buffer, buffer.duration - length, length, big ? 1 : 0.8);
}

/** The hit at the end of a roll: a big drum and a cymbal. The winner's is bigger. */
export function playImpact(big = false): void {
  if (drumHit && context && context.state === 'running') {
    // The winner gets the whole ring of the cymbal; the others a shorter one.
    playClip(drumHit, 0, big ? drumHit.duration : Math.min(1.6, drumHit.duration), big ? 1 : 0.75);
    if (big) thump(0.02, 0.4, 90, 30, 0.8);
    return;
  }
  thump(0, big ? 0.55 : 0.35, 160, 40, big ? 0.9 : 0.5);
  burst(0, big ? 2.2 : 1.1, big ? 0.22 : 0.14, { type: 'highpass', from: 5000 });
  if (big) {
    thump(0.02, 0.4, 90, 30, 1.2);
    burst(0.05, 1.6, 0.1, { type: 'bandpass', from: 1200, to: 300 });
  }
}

/** A little rising run for a place that is not a podium step. */
export function playPing(rank: number): void {
  tone(660 + (10 - Math.min(rank, 10)) * 40, 0, 0.18, 0.05, 'triangle');
}

/* ------------------------------------------------------ the VIP reveal button */

/**
 * A soft rising hum while the reveal button is held, climbing until the ring
 * is full. Returns a function that stops it (let go early, or the ring filled).
 */
export function startRiser(seconds: number): () => void {
  // Not waiting for "running": on the very first press the sound is still
  // starting up, and the hum simply begins as soon as it is ready.
  if (!context || context.state === 'closed') return () => undefined;
  const ctx = context;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(220, now);
  osc.frequency.exponentialRampToValueAtTime(880, now + seconds);
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(0.05, now + 0.08);
  gain.gain.linearRampToValueAtTime(0.09, now + seconds);
  osc.connect(gain).connect(ctx.destination);
  osc.start(now);
  let stopped = false;
  return () => {
    if (stopped) return;
    stopped = true;
    const t = ctx.currentTime;
    gain.gain.cancelScheduledValues(t);
    gain.gain.setValueAtTime(gain.gain.value, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    osc.stop(t + 0.15);
  };
}

/** The ring filled: a short bright chime. The projector does the big fanfare. */
export function playRevealChime(): void {
  [880, 1318.5].forEach((freq, i) => tone(freq, i * 0.09, 0.45, 0.1, 'sine'));
}
