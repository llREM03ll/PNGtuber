const TYPES = ['video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4']; // WebM first: it is the tested path

// Records canvas plus audio. Resolves once the recorder has started.
export async function startRecording(canvas, audioTracks) {
  const type = window.MediaRecorder && TYPES.find(t => MediaRecorder.isTypeSupported(t));
  if (!type) throw new Error('This browser cannot record video. Use a current Chrome or Edge.');
  const video = canvas.captureStream(30).getVideoTracks();
  const recorder = new MediaRecorder(new MediaStream([...video, ...audioTracks]), { mimeType: type, videoBitsPerSecond: 6e6 });
  const chunks = [];
  recorder.ondataavailable = e => e.data.size && chunks.push(e.data);
  const done = new Promise((res, rej) => {
    recorder.onstop = () => res(new Blob(chunks, { type }));
    recorder.onerror = e => rej(e.error);
  });
  recorder.start(1000); // do not wait for "start": it may not fire until audio flows
  return {
    async finish() {
      recorder.stop();
      const blob = await done;
      video.forEach(t => t.stop());
      if (!blob.size) throw new Error('The recording came out empty. Try again with this tab visible.');
      return { blob, name: 'conversation.' + (type.includes('mp4') ? 'mp4' : 'webm') };
    }
  };
}
