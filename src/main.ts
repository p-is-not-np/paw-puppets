import '@fontsource/fredoka/500.css';
import '@fontsource/fredoka/600.css';
import './style.css';
import { Cards, pose } from './cards';
import { Cast } from './cast';
import { Paint } from './paint';
import { puppet } from './puppets';
import { Sound } from './sound';
import { Stage, label } from './stage';
import { Eyes } from './tracker';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const video = $<HTMLVideoElement>('video');
const play = $<HTMLButtonElement>('play');
const stage = new Stage($<HTMLCanvasElement>('stage'));
const cards = new Cards($('cards'));
const sound = new Sound();
let cast = new Cast();
let playing = false;
let won = false;
let handAt = 0;

const ICONS = {
  loud: '<path d="M4 10v4h4l5 4V6L8 10z"/><path d="M16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11"/>',
  quiet: '<path d="M4 10v4h4l5 4V6L8 10z"/><path d="m17 10 4 4m0-4-4 4"/>',
  full: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
};
const icon = (el: HTMLElement, name: keyof typeof ICONS) => (el.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`);
icon($('mute'), 'loud');
icon($('full'), 'full');

/** A phone has less memory, and an upright picture is one zone anyway. */
const phone = Math.min(screen.width, screen.height) < 600;
let broken = false;

// The model loads behind the start screen, so Play is instant.
const eyes = Eyes.open(phone ? 1 : 2);
eyes.then(
  () => {
    play.disabled = false;
    play.textContent = 'Play';
  },
  (err) => {
    console.error(err);
    broken = true;
    problem(`The hand tracker could not start in this browser. ${reason(err)}`);
  },
);

/** The browser's own words, short enough to read out to someone who can fix it. */
const reason = (err: unknown) => `(${(err instanceof Error ? err.message || err.name : String(err)).slice(0, 120)})`;

function problem(text: string): void {
  $('start').hidden = false;
  $('start').dataset.problem = '';
  $('blurb').textContent = text;
  play.disabled = false;
  play.textContent = 'Try again';
}

play.onclick = async () => {
  if (broken) return location.reload();
  sound.wake();
  play.disabled = true;
  play.textContent = 'Starting the camera…';
  try {
    await eyes;
    await openCamera();
  } catch (err) {
    return problem(cameraProblem(err));
  }
  delete $('start').dataset.problem;
  $('start').hidden = true;
  $('tools').hidden = false;
  $('cards').hidden = false;
  handAt = performance.now();
  playing = true;
  void navigator.wakeLock?.request('screen').catch(() => {});
};

async function openCamera(): Promise<void> {
  if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('', 'NotSupportedError');
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    // Frames a second matter more here than pixels: a new one is the only news there is.
    video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 60 }, facingMode: 'user' },
  });
  stream.getVideoTracks()[0].addEventListener('ended', () => {
    playing = false;
    problem('The camera was disconnected.');
  });
  video.srcObject = stream;
  await video.play();
}

function cameraProblem(err: unknown): string {
  switch (err instanceof Error ? err.name : '') {
    case 'NotAllowedError':
      return 'Camera access is blocked. Allow it for this page, then try again.';
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'No camera found on this device.';
    case 'NotReadableError':
      return 'Another app is using the camera.';
    case 'NotSupportedError':
      return 'The camera needs an https or localhost address.';
    default:
      return `The camera could not start. ${reason(err)}`;
  }
}

// Leave the page and the camera light goes out. Come back and it is on again.
document.addEventListener('visibilitychange', () => {
  if (!playing) return;
  if (document.hidden) {
    for (const t of (video.srcObject as MediaStream | null)?.getTracks() ?? []) t.stop();
    video.srcObject = null;
  } else {
    handAt = performance.now();
    void openCamera().catch((err) => problem(cameraProblem(err)));
    void navigator.wakeLock?.request('screen').catch(() => {});
  }
});

/** Milliseconds, each a running average. */
const speed = { model: 0, delay: 0, gap: 0, draw: 0 };
const track = (key: keyof typeof speed, ms: number) => (speed[key] += (ms - speed[key]) * (speed[key] ? 0.08 : 1));
let shownFrom = 0;

function onHands(seen: Awaited<ReturnType<Eyes['look']>>): void {
  const now = performance.now();
  const { width, height } = seen.picture;
  const hands = seen.hands.map((h) => stage.toScreen(h, width, height));
  stage.show(seen.picture);
  shownFrom = seen.taken;
  track('model', seen.thinking);
  if (hands.length) handAt = now;
  for (const event of cast.step(hands, now)) {
    stage.react(event, now);
    if (event.type === 'bump') {
      sound.giggle();
      continue;
    }
    const { animal, at, size } = event;
    if (cards.find(animal)) {
      stage.name(`${label(animal)}!`, at, size, now);
      sound.animal(animal);
      sound.say(label(animal));
      if (cards.all) win(now);
    } else sound.animal(animal);
  }
  cards.live(new Set(cast.actors.map((a) => a.pair ?? a.kind)));
  $('hint').hidden = now - handAt < 3500 || won;
}

/** Looks at every new camera frame. One at a time, and always the newest, so a slow
 *  computer skips frames and never falls behind. */
async function watch(model: Eyes): Promise<void> {
  let taken = 0;
  let used = 0;
  let last = 0;
  let tell = () => {};
  const onFrame = (now: number, meta?: VideoFrameCallbackMetadata) => {
    taken = Math.max(used + 1e-3, meta?.captureTime ?? now);
    if (last) track('gap', now - last);
    last = now;
    video.requestVideoFrameCallback(onFrame);
    tell();
  };
  video.requestVideoFrameCallback(onFrame);
  for (;;) {
    if (taken <= used || !video.srcObject || !video.videoWidth) {
      await new Promise<void>((next) => (tell = next));
      continue;
    }
    used = taken;
    try {
      onHands(await model.look(video, video.videoWidth, video.videoHeight, taken));
    } catch (err) {
      // The camera can vanish between a frame and its picture.
      if (video.srcObject) console.error(err);
    }
  }
}
eyes.then(watch, () => {});

function win(now: number): void {
  won = true;
  party = now + 6000;
  sound.fanfare();
  setTimeout(() => ($('won').hidden = false), 900);
}
let party = 0;
$('again').onclick = () => {
  $('won').hidden = true;
  won = false;
  party = 0;
  cards.reset();
  cast = new Cast();
};

$('mute').onclick = () => {
  sound.on = !sound.on;
  $('mute').ariaPressed = String(sound.on);
  icon($('mute'), sound.on ? 'loud' : 'quiet');
  if (!sound.on) speechSynthesis?.cancel();
};
$('full').onclick = () => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}));
if (!document.fullscreenEnabled) $('full').hidden = true;
addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() === 'l' && !e.metaKey && !e.ctrlKey) $('speed').hidden = !$('speed').hidden;
});
addEventListener('resize', () => stage.fit());

/** The start screen: a few puppets on sticks. */
const PARADE = ['duck', 'bunny', 'lion', 'fox', 'crocodile'] as const;
const paint = new Paint();
function parade(now: number): void {
  const canvas = $<HTMLCanvasElement>('parade');
  const w = (canvas.width = canvas.clientWidth * 2);
  const h = (canvas.height = canvas.clientHeight * 2);
  const g = canvas.getContext('2d')!;
  const room = Math.min(h * 0.46, w / 9.5);
  PARADE.forEach((a, i) => {
    const t = now / 1000 + i * 1.7;
    const x = w / 2 + (i - 2) * Math.min(w / 5, room * 2);
    const hand = pose(a, x, h - room * (1.08 + 0.1 * Math.sin(t * 2.2)), room);
    const lean = Math.sin(t * 1.6) * 0.09;
    const [ox, oy] = [x, h];
    for (let k = 0; k < hand.length; k += 2) {
      const [dx, dy] = [hand[k] - ox, hand[k + 1] - oy];
      hand[k] = ox + dx * Math.cos(lean) - dy * Math.sin(lean);
      hand[k + 1] = oy + dx * Math.sin(lean) + dy * Math.cos(lean);
    }
    puppet(paint, a, hand, { t, look: [Math.sin(t * 0.7), 0.3], talk: Math.max(0, Math.sin(t * 3)) * 0.7, blink: t % 3.1 < 0.14 ? 1 : 0, happy: false, sleeve: ['#ff5d73', '#3aa8ff', '#33c27f', '#a472ff', '#ff7ac0'][i] });
    paint.flush(g, room * 0.022, room * 0.026);
  });
}

let before = performance.now();
let wrote = 0;
function frame(now: number): void {
  requestAnimationFrame(frame);
  const dt = Math.min(64, now - before);
  before = now;
  if (!$('start').hidden) return parade(now);
  const from = performance.now();
  if (now < party) stage.rain(from);
  stage.draw(cast.actors, from, dt);
  const done = performance.now();
  track('draw', done - from);
  if (shownFrom) {
    track('delay', done - shownFrom);
    shownFrom = 0;
  }
  if (!$('speed').hidden && now - wrote > 250) {
    wrote = now;
    $('speed').textContent = `camera to drawn ${speed.delay.toFixed(0)} ms\nhand model      ${speed.model.toFixed(0)} ms\ncamera          ${(1000 / (speed.gap || 1e9)).toFixed(0)} fps\ndrawing         ${speed.draw.toFixed(1)} ms`;
  }
}
requestAnimationFrame(frame);
if (import.meta.env.DEV) Object.assign(window, { game: { speed, cards, stage, sound, Sound, get cast() { return cast; } } });
