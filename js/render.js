const COLORS = ['#6a4cf0', '#c2410c'];

export function drawStage(g, { background, people, time }) {
  g.fillStyle = background;
  g.fillRect(0, 0, 1280, 720);
  people.forEach(({ closed, open, talking }, n) => {
    const x = 320 + n * 640;
    const lift = talking ? 14 + Math.sin(time * 22) * 6 : 0;
    const image = (talking && open) || closed;
    if (image) {
      const scale = Math.min(560 / image.width, 640 / image.height);
      const w = image.width * scale, h = image.height * scale;
      g.drawImage(image, x - w / 2, 700 - h - lift, w, h);
    } else { // placeholder: a plain square
      g.fillStyle = COLORS[n];
      g.fillRect(x - 150, 300 - lift, 300, 300);
    }
  });
}

export function drawTimeline(l, { duration, time, bins, on }) {
  l.clearRect(0, 0, 1000, 48);
  if (!duration) return;
  const css = getComputedStyle(document.documentElement);
  const colors = [css.getPropertyValue('--a'), css.getPropertyValue('--b')];
  for (let x = 0; x < 1000; x++) {
    const i = Math.floor(x / 1000 * bins);
    colors.forEach((color, n) => {
      if (!on(n, i)) return;
      l.fillStyle = color;
      l.fillRect(x, n * 24 + 2, 1, 20);
    });
  }
  l.fillStyle = css.getPropertyValue('--ink');
  l.fillRect(time / duration * 1000, 0, 2, 48);
}
