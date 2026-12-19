import json, urllib.request, os, sys
def get(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'kumsenye-library'})
    with urllib.request.urlopen(req, timeout=60) as r: return r.read()
def getj(url): return json.loads(get(url))

out = 'polyhaven'
want = ['concrete_road_barrier', 'concrete_road_barrier_02', 'covered_car', 'fire_hydrant',
        'rusted_wheel_rim_01', 'rusted_wheel_rim_02', 'modular_street_seating',
        'plastic_crate_01', 'plastic_crate_02', 'old_military_crate', 'hand_truck']
for slug in want:
    try:
        files = getj(f'https://api.polyhaven.com/files/{slug}')
        gltf = files.get('gltf', {})
        res = '1k' if '1k' in gltf else ('2k' if '2k' in gltf else list(gltf.keys())[0])
        entry = gltf[res]
        d = os.path.join(out, slug); os.makedirs(d, exist_ok=True)
        def dl(e, base):
            # gltf entry nests: {gltf: {url, include:{relpath: {...}}}}
            for fmt, node in e.items():
                if isinstance(node, dict) and 'url' in node:
                    name = os.path.basename(node['url'].split('?')[0])
                    p = os.path.join(base, name)
                    if not os.path.exists(p): open(p, 'wb').write(get(node['url']))
                if isinstance(node, dict):
                    for rel, sub in (node.get('include') or {}).items():
                        p = os.path.join(base, rel)
                        os.makedirs(os.path.dirname(p), exist_ok=True)
                        if not os.path.exists(p): open(p, 'wb').write(get(sub['url']))
        dl(entry, d)
        print('ok', slug, res)
    except Exception as ex:
        print('FAIL', slug, str(ex)[:100])
