import * as store from './store.js';
import { STEP, audioContext, loadTrack, play, recordingTracks } from './audio.js';
import { drawStage, drawTimeline } from './render.js';
import { startRecording } from './exporter.js';

const $ = id => document.getElementById(id);
const g = $('stage').getContext('2d'), l = $('line').getContext('2d');
const images = {}, tracks = [null, null], held = [false, false];
let marks = [[], []];
let ac, mode = null, startedAt = 0, from = 0, lastBin = 0, stopAudio, recording;

const say = text => { $('msg').textContent = text; };
const duration = () => Math.max(0, ...tracks.map(t => t?.buffer.duration || 0));
const save = (key, value) => store.set(key, value).catch(() => say('Could not save in this browser. Keep the tab open.'));

async function useImage(id, file) {
  try { images[id] = await createImageBitmap(file); }
  catch { say('That image could not be read. Use a PNG.'); }
}
async function useTrack(n, file) {
  say('Reading audio…');
  try { tracks[n] = await loadTrack(file); say('Audio ready.'); return true; }
  catch { say('This audio could not be read. Use MP3 or WAV.'); return false; }
}

for (const id of ['c0', 'o0', 'c1', 'o1']) $(id).onchange = async e => {
  const file = e.target.files[0];
  if (!file) return;
  await useImage(id, file);
  save(id, file);
};
[0, 1].forEach(n => $('a' + n).onchange = async e => {
  const file = e.target.files[0];
  if (!file) return;
  await stop();
  tracks[n] = null;
  from = 0;
  if (n === 0) { marks = [[], []]; save('marks', marks); }
  if (await useTrack(n, file)) save('a' + n, file);
});
for (const id of ['sens', 'bgc']) $(id).onchange = () => save(id, $(id).value);

// While exporting, show a progress bar instead of the animation.
function showProgress(on) {
  $('bar').hidden = !on;
  $('bar').value = 0;
  for (const id of ['stage', 'line']) $(id).classList.toggle('offscreen', on);
}

async function start(next) {
  await stop();
  if (!tracks[0]) return say('Add the first audio file.');
  if (next === 'mark' && tracks[1]) return say('With two tracks, no marking is needed.');
  if (next === 'export' && !tracks[1] && !marks.some(m => m.length)) return say('Mark the speakers first, or add a second track.');
  ac = audioContext();
  await ac.resume();
  const offset = next === 'export' || from >= duration() ? 0 : from;
  if (next === 'export') {
    $('out').replaceChildren();
    try { recording = await startRecording($('stage'), recordingTracks()); }
    catch (err) { return say(err.message); }
  }
  stopAudio = play(tracks.filter(Boolean).map(t => t.buffer), offset, next !== 'export');
  startedAt = ac.currentTime - offset;
  lastBin = Math.floor(offset / STEP);
  mode = next;
  showProgress(next === 'export');
  say({ export: 'Exporting in real time. Keep this tab visible.', mark: 'Hold 1 or 2 while that person talks.', play: 'Previewing.' }[next]);
}

async function stop(finished = false) {
  if (!mode) return;
  const was = mode, active = recording;
  mode = null;
  recording = null;
  stopAudio();
  showProgress(false);
  if (was === 'mark') save('marks', marks);
  if (!active) return say(finished ? 'Done.' : 'Stopped.');
  try {
    const { blob, name } = await active.finish();
    if (!finished) return say('Export cancelled.');
    showResult(blob, name);
  } catch (err) { say(err.message); }
}

function showResult(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement('a'), { href: url, download: name, textContent: `Save video (${name})` });
  $('out').replaceChildren(link);
  say('Export finished.');
}

$('play').onclick = () => start('play');
$('mark').onclick = () => start('mark');
$('exp').onclick = () => start('export');
$('stop').onclick = () => stop();
$('clear').onclick = async () => { await stop(); marks = [[], []]; from = 0; save('marks', marks); say('Marks cleared.'); };
$('reset').onclick = async () => {
  if (!$('reset').dataset.sure) { $('reset').dataset.sure = 1; $('reset').textContent = 'Press again to delete everything'; return; }
  await store.clear();
  location.reload();
};
$('line').onclick = async e => {
  if (mode === 'export') return;
  const box = $('line').getBoundingClientRect();
  const target = (e.clientX - box.left) / box.width * duration();
  await stop();
  from = target;
  const s = Math.floor(from);
  say(`Start point: ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}. Press Preview or Mark speakers.`);
};

const hold = (n, value) => { held[n] = value; $('s' + (n + 1)).classList.toggle('on', value); };
[0, 1].forEach(n => {
  const button = $('s' + (n + 1));
  button.onpointerdown = e => { button.setPointerCapture(e.pointerId); hold(n, true); };
  button.onpointerup = button.onpointercancel = () => hold(n, false);
});
onkeydown = e => { if (e.key === '1') hold(0, true); if (e.key === '2') hold(1, true); };
onkeyup = e => { if (e.key === '1') hold(0, false); if (e.key === '2') hold(1, false); };
onblur = () => { hold(0, false); hold(1, false); };

function frame() {
  const time = mode ? ac.currentTime - startedAt : from;
  const bin = Math.floor(time / STEP);
  const two = !!tracks[1];
  const threshold = 0.12 * (1 - $('sens').value / 101) ** 2 + 0.003;
  const loud = (n, i) => (tracks[two ? n : 0]?.envelope[i] || 0) > threshold;
  if (mode === 'mark') {
    // Punch-in: everything played over is replaced by what is held now.
    for (const n of [0, 1]) for (let i = Math.min(lastBin, bin); i <= bin; i++) marks[n][i] = held[n];
    lastBin = bin;
  }
  const speaking = n => !!mode && loud(n, bin) && (two || (mode === 'mark' ? held[n] : !!marks[n][bin]));
  drawStage(g, {
    background: $('bgc').value, time,
    people: [0, 1].map(n => ({ closed: images['c' + n], open: images['o' + n], talking: speaking(n) }))
  });
  drawTimeline(l, {
    duration: duration(), time, bins: Math.ceil(duration() / STEP),
    on: (n, i) => two ? loud(n, i) : !!marks[n][i]
  });
  if (mode === 'export') {
    const done = Math.min(time / duration(), 1);
    $('bar').value = done;
    say(`Exporting ${Math.floor(done * 100)}%. Keep this tab visible.`);
  }
  if (mode && time >= duration()) stop(true);
}

async function restore() {
  for (const id of ['sens', 'bgc']) { const v = await store.get(id); if (v) $(id).value = v; }
  for (const id of ['c0', 'o0', 'c1', 'o1']) { const f = await store.get(id); if (f) await useImage(id, f); }
  marks = (await store.get('marks')) || marks;
  for (const n of [0, 1]) { const f = await store.get('a' + n); if (f) await useTrack(n, f); }
  if (tracks[0] || Object.keys(images).length) say('Saved project restored.');
}

// A worker timer is throttled less than a page timer in the background.
new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),1000/30)']))).onmessage = frame;
restore().catch(() => say('Saved project could not be restored.'));
