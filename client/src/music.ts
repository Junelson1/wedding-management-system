// Soft instrumental loop generated with WebAudio — no audio file, nothing
// copyrighted. A slow pentatonic arpeggio over warm pad chords, quiet
// enough to sit under reading. Starts only from a user tap (autoplay
// policies) and stops cleanly on toggle off.

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let timer: ReturnType<typeof setInterval> | undefined;
let step = 0;

// C major pentatonic, two gentle octaves (Hz).
const MELODY = [523.25, 587.33, 659.25, 783.99, 880.0, 783.99, 659.25, 587.33];
// Pad chords: Cmaj7 -> Am7 -> Fmaj7 -> G6 (root, third, fifth, colour tone).
const CHORDS = [
  [261.63, 329.63, 392.0, 493.88],
  [220.0, 261.63, 329.63, 392.0],
  [174.61, 220.0, 261.63, 329.63],
  [196.0, 246.94, 293.66, 392.0],
];

function tone(freq: number, at: number, dur: number, peak: number, type: OscillatorType) {
  if (!ctx || !master) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(peak, at + 0.08);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(gain).connect(master);
  osc.start(at);
  osc.stop(at + dur + 0.1);
}

function scheduleBar() {
  if (!ctx) return;
  const barStart = ctx.currentTime + 0.05;
  const chord = CHORDS[Math.floor(step / MELODY.length) % CHORDS.length];
  if (step % MELODY.length === 0) {
    for (const freq of chord) tone(freq, barStart, 4.4, 0.035, 'sine');
  }
  tone(MELODY[step % MELODY.length], barStart, 1.6, 0.07, 'triangle');
  step += 1;
}

export function startMusic(): boolean {
  try {
    ctx ??= new AudioContext();
    if (!master) {
      master = ctx.createGain();
      master.gain.value = 0.9;
      master.connect(ctx.destination);
    }
    void ctx.resume();
    step = 0;
    scheduleBar();
    timer = setInterval(scheduleBar, 550);
    return true;
  } catch {
    return false;
  }
}

export function stopMusic() {
  clearInterval(timer);
  timer = undefined;
  if (ctx) void ctx.suspend();
}
