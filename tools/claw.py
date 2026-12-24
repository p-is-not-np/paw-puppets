"""How far must an open hand curl before it is a lion? usage: claw.py npz_dir shapes.json
Curls real open hands towards the camera, as in a "rawr", and asks the net."""
import base64, json, sys, numpy as np
from pathlib import Path
SRC, net = Path(sys.argv[1]), json.load(open(sys.argv[2]))
dec = lambda b: np.frombuffer(base64.b64decode(b), '<f4')
mu, sd = dec(net['mean']), dec(net['std']); L = [(dec(l['w']), dec(l['b'])) for l in net['layers']]
FINGERS = [[1,2,3,4],[5,6,7,8],[9,10,11,12],[13,14,15,16],[17,18,19,20]]
PAIRS = [(4,8),(4,12),(4,16),(4,20),(8,12),(12,16),(16,20),(8,20),(4,5),(4,17),(4,6),(4,10)]
def features(p):
    q = p - p.mean(1, keepdims=True); q = q / np.sqrt((q**2).sum(-1).mean(1))[:, None, None]
    d = lambda a, b: np.linalg.norm(q[:, a] - q[:, b], axis=-1); f = [q.reshape(len(q), -1)]
    for g in FINGERS:
        al = sum(d(g[i], g[i+1]) for i in range(3)); f += [(d(g[0], g[3]) / al)[:, None], d(0, g[3])[:, None], d(0, g[1])[:, None]]
    return np.concatenate(f + [d(a, b)[:, None] for a, b in PAIRS], 1)
def ask(p):
    v = (features(p) - mu) / sd
    for i, (w, b) in enumerate(L): v = v @ w.reshape(len(b), -1).T + b; v = np.maximum(v, 0) if i < len(L) - 1 else v
    return v.argmax(1)
def curl(p, knuckle, middle, end):
    """Degrees at each joint, towards the camera, so every bone looks shorter by its cosine."""
    q = p.copy(); total = np.radians(np.cumsum([knuckle, middle, end]))
    for f, share in zip(FINGERS, (.45, 1, 1, 1, 1)):
        at = p[:, f[0]]
        for j in range(3): at = at + (p[:, f[j+1]] - p[:, f[j]]) * np.cos(total[j] * share); q[:, f[j+1]] = at
    return q
if __name__ == '__main__':
    open_ = np.concatenate([np.load(SRC / f'test_{c}.npz')['pts'][:1500] for c in ('palm', 'stop')]).astype('f8'); open_[..., 0] *= .75
    names = net['animals']; print('bend at the middle joint -> what the net says')
    for k in (0, 15):
        for m in (0, 15, 25, 35, 45, 55, 65, 75, 85):
            got = np.bincount(ask(curl(open_, k, m, m * .6)), minlength=len(names)) / len(open_); top = got.argsort()[::-1][:4]
            print(f'knuckle {k:2d} middle {m:2d}: ' + '  '.join(f'{names[i]} {100*got[i]:.0f}%' for i in top if got[i] > .01))
