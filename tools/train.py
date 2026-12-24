"""Hand shape -> animal. A tiny MLP over 2D landmarks, trained on HaGRIDv2.
usage: train.py npz_dir out.json [seconds]

HaGRID does not store image sizes, so x and y have an unknown ratio. Every sample is
stretched to a random plausible one, which also teaches the net about foreshortening."""
import base64, json, sys, time
from pathlib import Path
import numpy as np, torch, torch.nn as nn, torch.nn.functional as F
SRC, OUT, SECS = Path(sys.argv[1]), sys.argv[2], float(sys.argv[3]) if len(sys.argv) > 3 else 45
ANIMALS = {
  'bunny': ['peace', 'peace_inverted', 'two_up', 'two_up_inverted', 'three2', 'three_gun'],
  'giraffe': ['one', 'mute', 'middle_finger', 'point'],
  'unicorn': ['little_finger'],
  'triceratops': ['three', 'three3'],
  'open': ['palm', 'stop', 'stop_inverted', 'four'],
  'fox': ['rock'], 'cow': ['call'], 'rooster': ['ok'],
  'turtle': ['fist', 'like', 'dislike'],
  'duck': ['grip'], 'lion': ['grabbing'], 'crocodile': ['thumb_index'],
  'none': ['no_gesture'],
}
NAMES = list(ANIMALS)
torch.manual_seed(7); np.random.seed(7); torch.set_num_threads(6)

def load(split):
    X, y, src, users = [], [], [], []
    k = 0
    for a, classes in enumerate(ANIMALS.values()):
        for c in classes:
            d = np.load(SRC / f'{split}_{c}.npz'); X.append(d['pts']); n = len(d['pts'])
            y.append(np.full(n, a)); src.append(np.full(n, k)); users.append(d['users']); k += 1
    return (torch.tensor(np.concatenate(X)), torch.tensor(np.concatenate(y)), torch.tensor(np.concatenate(src)), np.concatenate(users))

FINGERS = [[1,2,3,4],[5,6,7,8],[9,10,11,12],[13,14,15,16],[17,18,19,20]]
PAIRS = [(4,8),(4,12),(4,16),(4,20),(8,12),(12,16),(16,20),(8,20),(4,5),(4,17),(4,6),(4,10)]
def features(p):
    """Must match features() in src/shape.ts. p: N x 21 x 2, square pixels."""
    q = p - p.mean(1, keepdim=True)
    s = q.pow(2).sum(-1).mean(1).sqrt().clamp_min(1e-6)[:, None, None]
    q = q / s
    d = lambda a, b: (q[:, a] - q[:, b]).norm(dim=-1)
    f = [q.reshape(len(q), -1)]
    for g in FINGERS:
        along = sum(d(g[i], g[i+1]) for i in range(3))
        f += [(d(g[0], g[3]) / along.clamp_min(1e-6))[:, None], d(0, g[3])[:, None], d(0, g[1])[:, None]]
    f += [d(a, b)[:, None] for a, b in PAIRS]
    return torch.cat(f, 1)

def swing(q, joint, moved, toward, angle):
    """Turn `moved` about `joint`. A positive angle takes them away from the point `toward`."""
    o = q[:, joint].clone(); a = q[:, moved[-1]] - o; b = toward - o
    t = -torch.sign(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]) * angle
    c, s = t.cos()[:, None], t.sin()[:, None]; v = q[:, moved] - o[:, None]
    q[:, moved] = torch.stack([v[..., 0] * c - v[..., 1] * s, v[..., 0] * s + v[..., 1] * c], -1) + o[:, None]

def talk(q, y):
    """Kids make the duck and the crocodile speak. The photos show them holding still, so open and shut the jaws."""
    for name, fingers, lo, hi in (('duck', [1, 2, 3, 4], -.12, .3), ('crocodile', [1], -.28, .08)):
        k = ((y == NAMES.index(name)) & (torch.rand(len(y)) < .7)).nonzero()[:, 0]
        if not len(k): continue
        h = q[k]; r = lambda: lo + torch.rand(len(k)) * (hi - lo)
        tips = h[:, [f * 4 + 4 for f in fingers]].mean(1); thumb = h[:, 4].clone()
        a, b, c = r(), r(), r()
        for f in fingers:
            m = f * 4 + 1
            swing(h, m, [m + 1, m + 2, m + 3], thumb, a)
            swing(h, m + 1, [m + 2, m + 3], thumb, b)
            if name == 'duck': swing(h, m + 2, [m + 3], thumb, c)
        swing(h, 2, [3, 4], tips, r() * 1.6)
        q[k] = h
    return q

def rawr(q, y):
    """The photos of claws are all bent hard. A kid's claw is an open hand with the fingers somewhat
    bent, so make those: every bone looks shorter by the cosine of its angle to the picture.
    Slightly bent is still an open hand. In between is left out, because nobody can say."""
    k = ((y == NAMES.index('open')) & (torch.rand(len(y)) < .5)).nonzero()[:, 0]
    if not len(k): return q, y
    h, n = q[k], len(k); u = lambda lo, hi: lo + torch.rand(n) * (hi - lo)
    claw = torch.rand(n) < .5
    bend = torch.where(claw, u(27, 95), u(0, 15)); knuckle = torch.where(claw, u(-10, 25), u(-5, 8)); end = bend * u(.35, .9)
    thumb = u(.15, .8); out = h.clone()
    for g in FINGERS:
        share = thumb if g[0] == 1 else u(.8, 1.2)
        at = h[:, g[0]]; turn = knuckle * share
        for j, more in ((1, 0), (2, bend * share), (3, end * share)):
            turn = turn + more; at = at + (h[:, g[j]] - h[:, g[j - 1]]) * turn.deg2rad().cos()[:, None]; out[:, g[j]] = at
    q[k] = out; y = y.clone(); y[k[claw]] = NAMES.index('lion')
    return q, y

def pinky(q, y, always=False):
    """Small hands cannot lift the little finger alone. The ring finger comes along, and the middle one a bit."""
    k = ((y == NAMES.index('unicorn')) & (torch.rand(len(y)) < (1 if always else .6))).nonzero()[:, 0]
    if not len(k): return q
    h = q[k]
    for base, most in ((13, .6), (9, .3)):
        t = torch.rand(len(k), 1, 1) * most
        up = h[:, base:base + 1] + (h[:, 18:21] - h[:, 17:18]) * 1.15
        h[:, base + 1:base + 4] = h[:, base + 1:base + 4] * (1 - t) + up * t
    q[k] = h
    return q

def augment(p, strong=True, y=None):
    n = len(p); r = torch.tensor([.5625, .75, 1., 1.3333])[torch.randint(4, (n,))] * (1 + .08 * torch.randn(n))
    q = p.clone(); q[..., 0] *= r[:, None]
    if y is not None: q = talk(q, y)
    q = q - q.mean(1, keepdim=True)
    if not strong: return q
    q[..., 0] *= torch.where(torch.rand(n) < .5, -1., 1.)[:, None]
    a = torch.where(torch.rand(n) < .8, torch.randn(n) * .5, (torch.rand(n) - .5) * 6.283)
    c, s = a.cos()[:, None], a.sin()[:, None]
    q = torch.stack([q[..., 0] * c - q[..., 1] * s, q[..., 0] * s + q[..., 1] * c], -1)
    size = q.pow(2).sum(-1).mean(1).sqrt()[:, None, None]
    return q + torch.randn_like(q) * size * (torch.rand(n)[:, None, None] * .07)

X, y, src, u = load('train'); Xt, yt, srct, ut = load('test')
print('hands', len(X), 'test', len(Xt), 'people shared by both', len(set(u) & set(ut)))
# Every animal equally often, then every source shape within it. "none" is small, so less of it.
aw = torch.ones(len(NAMES)); aw[NAMES.index('none')] = .35
per_src = torch.bincount(src); srcs_in = torch.tensor([len(c) for c in ANIMALS.values()])
w = aw[y] / srcs_in[y] / per_src[src]
D = features(augment(X[:4])).shape[1]
net = nn.Sequential(nn.Linear(D, 128), nn.ReLU(), nn.Linear(128, 64), nn.ReLU(), nn.Linear(64, len(NAMES)))
f0 = features(augment(X[torch.randint(len(X), (40000,))])); mu, sd = f0.mean(0), f0.std(0).clamp_min(1e-3)
opt = torch.optim.AdamW(net.parameters(), 3e-3, weight_decay=1e-3); t0 = time.time(); step = 0
pool = torch.multinomial(w, 2_000_000, replacement=True); B = 2048
while (el := time.time() - t0) < SECS:
    for g in opt.param_groups: g['lr'] = 3e-3 * .5 * (1 + np.cos(np.pi * el / SECS)) + 1e-5
    i = pool[(torch.arange(B) + step * B) % len(pool)]
    hands, animal = rawr(pinky(X[i].clone(), y[i]), y[i])
    loss = F.cross_entropy(net((features(augment(hands, y=animal)) - mu) / sd), animal, label_smoothing=.05)
    opt.zero_grad(); loss.backward(); opt.step(); step += 1
net.eval()
with torch.no_grad():
    P = net((features(augment(Xt, strong=False)) - mu) / sd).softmax(1); pred = P.argmax(1)
C = torch.zeros(len(NAMES), len(NAMES), dtype=torch.long).index_put_((yt, pred), torch.ones(len(yt), dtype=torch.long), accumulate=True)
print('steps', step, 'accuracy on unseen people %.4f' % (pred == yt).float().mean())
sure = P.max(1).values > .6
print('when sure (%.1f%% of hands): %.4f' % (100 * sure.float().mean(), (pred == yt)[sure].float().mean()))
for k, n in enumerate(NAMES):
    row = C[k].float() / C[k].sum(); worst = [(NAMES[j], round(100 * row[j].item(), 1)) for j in row.argsort(descending=True)[1:3] if j != k]
    print(f'{n:12s} {100 * row[k]:.1f}%  then {worst}')
with torch.no_grad():
    moving = ((yt == NAMES.index('duck')) | (yt == NAMES.index('crocodile'))).nonzero()[:, 0]
    Pm = net((features(augment(Xt[moving], strong=False, y=yt[moving])) - mu) / sd).argmax(1)
    print('duck and crocodile while talking: %.4f' % (Pm == yt[moving]).float().mean())
    k = (yt == NAMES.index('unicorn')).nonzero()[:, 0]
    Pp = net((features(augment(pinky(Xt[k].clone(), yt[k], True), strong=False)) - mu) / sd).argmax(1)
    print('unicorn with the ring finger coming along: %.4f' % (Pp == yt[k]).float().mean())
enc = lambda t: base64.b64encode(t.detach().numpy().astype('<f4').tobytes()).decode()
json.dump({'animals': NAMES, 'sizes': [D, 128, 64, len(NAMES)], 'mean': enc(mu), 'std': enc(sd),
           'layers': [{'w': enc(l.weight), 'b': enc(l.bias)} for l in net if isinstance(l, nn.Linear)]}, open(OUT, 'w'))
# One worked example, so the TypeScript copy of this can be checked against it.
ex = augment(Xt[::4001], strong=False)
with torch.no_grad(): out = net((features(ex) - mu) / sd).softmax(1)
json.dump({'points': ex.tolist(), 'probabilities': out.tolist()}, open(Path(OUT).parent.parent / 'test/shapes.check.json', 'w'))
