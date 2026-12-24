"""HaGRIDv2 annotations -> one npz of 2D hands per class. usage: extract.py annotations.zip out_dir"""
import json, sys, zipfile, zlib
from multiprocessing import Pool
from pathlib import Path
import numpy as np
SRC, OUT = sys.argv[1], Path(sys.argv[2])
CLASSES = '''call dislike fist four grabbing grip like little_finger middle_finger mute no_gesture ok one palm peace
peace_inverted point rock stop stop_inverted three three2 three3 three_gun thumb_index two_up two_up_inverted'''.split()
CAP = 26000
def job(a):
    split, name = a
    d = json.loads(zipfile.ZipFile(SRC).read(f'annotations/{split}/{name}.json'))
    pts, users, hits = [], [], 0
    for rec in d.values():
        for label, lm in zip(rec['labels'], rec['hand_landmarks'] or []):
            if len(lm) != 21 or label != name: continue
            pts.append(lm); users.append(zlib.crc32(str(rec['user_id']).encode()))
        if len(pts) >= CAP: break
    np.savez(OUT / f'{split}_{name}.npz', pts=np.array(pts, 'f4'), users=np.array(users, 'u4'))
    return split, name, len(pts), len(set(users))
if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    with Pool(6) as p:
        for r in p.imap_unordered(job, [(s, c) for s in ('train', 'test') for c in CLASSES]): print(*r, flush=True)
