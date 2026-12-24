"""A few real photos of the shapes only HaGRIDv2 has, read out of its 50 GB zips with range requests."""
import io, json, sys, zipfile, urllib.request, concurrent.futures as cf
from pathlib import Path
from PIL import Image, ImageOps
OUT, PER = Path(sys.argv[1]), int(sys.argv[2])
BASE = 'https://rndml-team-cv.obs.ru-moscow-1.hc.sbercloud.ru/datasets/hagrid_v2/hagrid_v2_zip/%s.zip'
class Remote(io.RawIOBase):
    def __init__(s, url):
        s.url, s.pos = url, 0; s.size = int(urllib.request.urlopen(urllib.request.Request(url, method='HEAD'), timeout=20).headers['Content-Length'])
    def seekable(s): return True
    def readable(s): return True
    def tell(s): return s.pos
    def seek(s, o, w=0): s.pos = o if w == 0 else s.pos + o if w == 1 else s.size + o; return s.pos
    def readinto(s, b):
        n = min(len(b), s.size - s.pos)
        if n <= 0: return 0
        d = urllib.request.urlopen(urllib.request.Request(s.url, headers={'Range': f'bytes={s.pos}-{s.pos+n-1}'}), timeout=60).read()
        b[:len(d)] = d; s.pos += len(d); return len(d)
def job(c):
    z = zipfile.ZipFile(io.BufferedReader(Remote(BASE % c), 4 << 20)); names = [n for n in z.namelist() if n.lower().endswith(('.jpg', '.jpeg', '.png'))]
    got = 0
    for k in range(PER):
        im = ImageOps.exif_transpose(Image.open(io.BytesIO(z.read(names[int(len(names) * (k + .5) / PER)])))).convert('RGB')
        im = ImageOps.pad(im, (720, 720), color=(96, 100, 118)); im.save(OUT / f'{c}_{k}.jpg', quality=88); got += 1
    return c, len(names), got
with cf.ThreadPoolExecutor(3) as ex:
    for f in cf.as_completed([ex.submit(job, c) for c in ('grip', 'grabbing', 'thumb_index')]):
        try: print(*f.result(), flush=True)
        except Exception as e: print('failed', repr(e)[:200], flush=True)
json.dump(sorted(p.name for p in OUT.glob('*_[0-9]*.jpg')), open(OUT / 'index.json', 'w'))
