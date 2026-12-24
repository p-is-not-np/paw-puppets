"""Typical hands per shape. With no picks: a contact sheet. With picks (name=k,...): writes poses.json."""
import json, sys, numpy as np
from pathlib import Path
from PIL import Image, ImageDraw
src, out = Path(sys.argv[1]), sys.argv[2]
names = sys.argv[3].split(',')
F=[[0,1,2,3,4],[0,5,6,7,8],[5,9,10,11,12],[9,13,14,15,16],[13,17,18,19,20],[0,17]]
C=['#e33','#38f','#2a2','#a3c','#f80','#888']
def typical(n):
    p = np.load(src/f'train_{n}.npz')['pts'][:12000].astype('f8').copy(); p[...,0]*=.75
    p -= p.mean(1,keepdims=True); p /= np.sqrt((p**2).sum(-1).mean(1))[:,None,None]
    right = p[:,5,0] > p[:,17,0]; p[~right,:,0]*=-1          # one handedness: index right of pinky
    m = np.median(p,0); e=((p-m)**2).sum((1,2)); return p[np.argsort(e)[:240:20]]
if len(sys.argv) < 5:
    S=130; im=Image.new('RGB',(S*12+110,S*len(names)),'white'); d=ImageDraw.Draw(im)
    for r,n in enumerate(names):
        d.text((4,r*S+50),n,fill='black')
        for c,q in enumerate(typical(n)):
            q=q-(q.min(0)+q.max(0))/2; q=q/abs(q).max()*S*.42+[110+c*S+S/2,r*S+S/2]
            for f,col in zip(F,C): d.line([tuple(q[k]) for k in f],fill=col,width=3)
            d.text((112+c*S,r*S+2),str(c),fill='black')
    im.save(out)
else:
    poses = {}
    for spec in sys.argv[4].split(','):
        animal, n, k = spec.split(':'); q = typical(n)[int(k)]
        size = max(np.hypot(*(q[0]-q[9])), np.hypot(*(q[0]-q[5])), 1e-6)
        poses[animal] = [round(float(v), 3) for v in (q / size).flatten()]
    poses['octopus'] = [round(-v, 3) for v in poses['peacock']]
    json.dump(poses, open(out, 'w'), separators=(',', ':'))
