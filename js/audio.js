export const STEP = 0.05; // seconds per loudness bin
let context, destination;

export function audioContext() {
  if (!context) {
    context = new AudioContext();
    destination = context.createMediaStreamDestination();
  }
  return context;
}
export const recordingTracks = () => destination.stream.getAudioTracks();

// Decodes a file and precomputes loudness so animation is deterministic.
export async function loadTrack(file) {
  const buffer = await audioContext().decodeAudioData(await file.arrayBuffer());
  const size = Math.floor(buffer.sampleRate * STEP);
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
  const envelope = [];
  for (let start = 0; start < buffer.length; start += size) {
    const end = Math.min(start + size, buffer.length);
    envelope.push(Math.max(...channels.map(data => {
      let sum = 0;
      for (let i = start; i < end; i++) sum += data[i] * data[i];
      return Math.sqrt(sum / (end - start));
    })));
  }
  return { buffer, envelope };
}

export function play(buffers, offset, audible) {
  const sources = buffers.filter(b => offset < b.duration).map(b => {
    const source = context.createBufferSource();
    source.buffer = b;
    if (audible) source.connect(context.destination); // silent while exporting
    source.connect(destination);
    source.start(0, offset);
    return source;
  });
  return () => sources.forEach(s => s.stop());
}
