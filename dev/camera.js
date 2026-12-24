// A stand-in camera for tests: real photos side by side, 30 times a second.
// window.scene = { photos: [{ name, x, y, size, flip }], drift }
(() => {
  const c = document.createElement('canvas'); [c.width, c.height] = window.innerWidth < window.innerHeight ? [720, 1280] : [1280, 720]; const g = c.getContext('2d');
  const cache = (window.pics = {}); const pic = (n) => { if (!cache[n]) { cache[n] = new Image(); cache[n].src = '/testdata.local/' + n; } return cache[n]; };
  window.scene = { photos: [], drift: 0 }; window.preload = (ns) => Promise.all(ns.map((n) => pic(n).decode?.()));
  let t = 0; setInterval(() => { t += 1 / 30; g.fillStyle = '#6d7285'; g.fillRect(0, 0, c.width, c.height);
    window.scene.photos.forEach((p, i) => { const im = pic(p.name); if (im.complete === false) return; const d = window.scene.drift; g.save(); g.translate(p.x + Math.sin(t * 2 + i) * d, p.y + Math.cos(t * 1.7 + i) * d * .6); if (p.flip) g.scale(-1, 1); g.rotate(p.turn || 0); g.drawImage(im, -p.size / 2, -p.size / 2, p.size, p.size); g.restore(); }); }, 1000 / 30);
  Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: async () => c.captureStream(30) } });
})();
