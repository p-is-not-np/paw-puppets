"""A few real photos per hand shape from HaGRID (CC BY-SA 4.0 variant), for end-to-end tests. Never shipped."""
import json, sys, time, urllib.request, concurrent.futures as cf
from pathlib import Path
out = Path(sys.argv[1]); per = int(sys.argv[2])
API = 'https://datasets-server.huggingface.co/rows?dataset=Jayabalambika/hagrid-classification-512p-dataset&config=default&split=train&offset=%d&length=%d'
TOTAL = 507050
def get(url, tries=4):
    for i in range(tries):
        try: return urllib.request.urlopen(url, timeout=20).read()
        except Exception as e:
            err = e; time.sleep(1.5 * (i + 1))
    raise err
def chunk(offset):
    d = json.loads(get(API % (offset, per)))
    names = d['features'][1]['type']['names']
    return [(r['row_idx'], names[r['row']['label']], r['row']['image']['src']) for r in d['rows']]
def save(row):
    i, name, url = row
    p = out / f'{name}_{i}.jpg'
    if not p.exists(): p.write_bytes(get(url))
    return name
offsets = [int(TOTAL * (k + .5) / 54) for k in range(54)]
with cf.ThreadPoolExecutor(6) as ex:
    rows = []
    for f in [ex.submit(chunk, o) for o in offsets]:
        try: rows += f.result()
        except Exception as e: print('skip', e)
with cf.ThreadPoolExecutor(12) as ex: got = list(ex.map(save, rows))
json.dump(sorted(p.name for p in out.glob('*_[0-9]*.jpg')), open(out / 'index.json', 'w'))
from collections import Counter; print(Counter(got))
