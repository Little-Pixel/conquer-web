"""Readers for Conquer Online 5187 client files.

Formats ported from the Preservation CO client (Apache-2.0, (c) dek / Preservation
Conquer project, https://github.com/deklol/Preservation-CO-Client): WDF path hash,
WDF directory, GameMap.dat, DMap, PUL puzzle and map scene layouts.
"""
import os
import struct

M32 = 0xFFFFFFFF
OVERLAY_DIR = '_overlay'
OVERLAY_ID = 2_000_000_000   # identifiants des modèles/textures du client _overlay (évite les collisions avec le 5187)


def rotl32(v, n):
    return ((v << n) | (v >> (32 - n))) & M32


def wdf_path_id(path):
    """TQ archive hash of a lower-cased, '/' separated virtual path."""
    data = path.lower().replace('\\', '/').encode('ascii')
    words = [0] * ((len(data) + 3) // 4 + 2)
    for i, b in enumerate(data):
        words[i // 4] |= b << ((i % 4) * 8)
    words[-2] = 0x9BE74448
    words[-1] = 0x66F42C48
    value, left, right = 0xF4FA8928, 0x7758B42B, 0x37A8470E
    for word in words:
        value = rotl32(value, 1)
        mix = 0x267B0B11 ^ value
        right ^= word
        left ^= word
        f1 = ((mix + left) & M32 | 0x02040801) & 0xBFEF7FDF
        prod = f1 * right
        low, high = prod & M32, prod >> 32
        if high:
            low = (low + 1) & M32
        folded = low + high
        low = folded & M32
        if folded >> 32:
            low = (low + 1) & M32
        next_right = low
        f2 = ((mix + right) & M32 | 0x00804021) & 0x7DFEFBFF
        right = next_right
        prod = left * f2
        low, high = prod & M32, prod >> 32
        folded = high + high
        dh = folded & M32
        if folded >> 32:
            low = (low + 1) & M32
        folded = low + dh
        low = folded & M32
        if folded >> 32:
            low = (low + 2) & M32
        left = low
    return right ^ left


class Client:
    """Case-insensitive access to loose files, then data.wdf / c3.wdf."""

    def __init__(self, root, overlay=True):
        self.root = root
        self._dir_cache = {}
        self.archives = []
        self._wdb = None
        # Client plus récent (ex. 5611, classes Moine/Pirate) monté en « _overlay » : lu seulement en
        # dernier recours, pour les fichiers absents du client 5187.
        ov = os.path.join(root, OVERLAY_DIR)
        self.overlay = Client(ov, overlay=False) if overlay and os.path.isdir(ov) else None
        for name in ('data.wdf', 'c3.wdf'):
            p = self._loose(name)
            if not p:
                continue
            f = open(p, 'rb')
            sig, count, off = struct.unpack('<III', f.read(12))
            assert sig == 0x57444650, name
            f.seek(off)
            raw = f.read(count * 16)
            entries = {}
            for i in range(count):
                eid, eoff, size, _ = struct.unpack_from('<IIII', raw, i * 16)
                entries[eid] = (eoff, size)
            self.archives.append((f, entries))

    def _listdir(self, d):
        if d not in self._dir_cache:
            try:
                self._dir_cache[d] = {n.lower(): n for n in os.listdir(d)}
            except OSError:
                self._dir_cache[d] = {}
        return self._dir_cache[d]

    def _loose(self, vpath):
        cur = self.root
        for part in vpath.replace('\\', '/').split('/'):
            if not part:
                continue
            name = self._listdir(cur).get(part.lower())
            if name is None:
                return None
            cur = os.path.join(cur, name)
        return cur if os.path.isfile(cur) else None

    def read(self, vpath):
        p = self._loose(vpath)
        if p:
            with open(p, 'rb') as f:
                return f.read()
        h = wdf_path_id(vpath)
        for f, entries in self.archives:
            if h in entries:
                off, size = entries[h]
                f.seek(off)
                return f.read(size)
        if self.overlay:
            return self.overlay.read(vpath)
        return None

    def wdb(self):
        """Base ini/c3.wdb (clients ≥ 5500) : {'obj','tex': id → chemin, 'armor','armet','weapon','mount': clé → [(mesh, tex)]}."""
        if self._wdb is None:
            p = self._loose('ini/c3.wdb')
            self._wdb = parse_wdb(open(p, 'rb').read()) if p else {}
        return self._wdb

    def listdir(self, vdir):
        """Noms des fichiers d'un dossier du client (fichiers libres uniquement)."""
        cur = self.root
        for part in vdir.replace('\\', '/').split('/'):
            if not part:
                continue
            name = self._listdir(cur).get(part.lower())
            if name is None:
                return []
            cur = os.path.join(cur, name)
        return sorted(self._listdir(cur).values()) if os.path.isdir(cur) else []

    def exists(self, vpath):
        return self.read(vpath) is not None


def fixed(b, off, n):
    s = b[off:off + n]
    z = s.find(b'\0')
    return (s if z < 0 else s[:z]).decode('latin1').replace('\\', '/')


def parse_ini(data):
    """Parse TQ ini/ani text into {section: {key: value}} (case-insensitive keys)."""
    out, cur = {}, None
    for line in data.decode('latin1', 'replace').splitlines():
        line = line.strip()
        if not line or line.startswith(';') or line.startswith('//'):
            continue
        if line.startswith('[') and ']' in line:
            cur = out.setdefault(line[1:line.index(']')].strip().lower(), {})
        elif cur is not None and '=' in line:
            k, v = line.split('=', 1)
            cur.setdefault(k.strip().lower(), v.strip())
    return out


def ani_frames(ani, section):
    s = ani.get(section.lower())
    if not s:
        return []
    n = int(s.get('frameamount', '1') or 1)
    return [s.get(f'frame{i}', '').replace('\\', '/') for i in range(n) if s.get(f'frame{i}')]


def game_map_catalog(client):
    d = client.read('ini/GameMap.dat')
    n = struct.unpack_from('<I', d)[0]
    o, recs = 4, {}
    for _ in range(n):
        mid, ln = struct.unpack_from('<II', d, o)
        o += 8
        path = d[o:o + ln].split(b'\0')[0].decode('latin1').replace('\\', '/')
        o += ln
        tile = struct.unpack_from('<I', d, o)[0]
        o += 4
        recs[mid] = (path, tile)
    return recs


def parse_dmap(b):
    o = 0
    header = struct.unpack_from('<II', b, o); o += 8
    puzzle = fixed(b, o, 260); o += 260
    w, h = struct.unpack_from('<II', b, o); o += 8
    access = bytearray(w * h)
    surface = bytearray(w * h)
    elevation = [0] * (w * h)
    for y in range(h):
        for x in range(w):
            a, s, e = struct.unpack_from('<hhh', b, o); o += 6
            access[y * w + x] = 1 if a != 0 else 0
            surface[y * w + x] = s & 0xFF
            elevation[y * w + x] = e
        o += 4
    (pc,) = struct.unpack_from('<i', b, o); o += 4
    portals = []
    for _ in range(pc):
        portals.append(struct.unpack_from('<iii', b, o)); o += 12
    (oc,) = struct.unpack_from('<i', b, o); o += 4
    scenes, terrains, effects = [], [], []
    ext = header[0] == 1005
    for _ in range(oc):
        (t,) = struct.unpack_from('<i', b, o); o += 4
        if t == 0:
            (t,) = struct.unpack_from('<i', b, o); o += 4
        if t == 1:
            p = fixed(b, o, 260); o += 260
            x, y = struct.unpack_from('<ii', b, o); o += 8
            scenes.append((p, x, y))
        elif t in (4, 24):
            p = fixed(b, o, 260); o += 260
            sec = fixed(b, o, 128); o += 128
            vals = struct.unpack_from('<iiiiiiI', b, o); o += 28
            terrains.append((p, sec) + vals)
        elif t == 10:
            eff = fixed(b, o, 64); o += 64
            x, y = struct.unpack_from('<ii', b, o); o += 8
            effects.append((eff, x, y))
        elif t == 19:
            o += 96 if ext else 72
        elif t == 15:
            o += 260 + 24 if ext else 276
        else:
            raise ValueError(f'DMap: objet de type {t} non géré')
    return dict(header=header, puzzle=puzzle, width=w, height=h, access=access, surface=surface,
                elevation=elevation, portals=portals, scenes=scenes, terrains=terrains, effects=effects)


def parse_pul(b):
    if b.startswith(b'TqTerrain'):
        raise ValueError('carte PUX en couches : non gérée pour le moment')
    kind = fixed(b, 0, 8)
    assert kind.startswith('PUZZLE'), kind
    ani = fixed(b, 8, 256)
    cols, rows = struct.unpack_from('<ii', b, 264)
    tiles = list(struct.unpack_from(f'<{cols * rows}h', b, 272))
    return dict(ani=ani, columns=cols, rows=rows, tiles=tiles)


def parse_scene(b):
    o = 0
    (n,) = struct.unpack_from('<i', b, o); o += 4
    parts = []
    for _ in range(n):
        ani = fixed(b, o, 256); o += 256
        sec = fixed(b, o, 64); o += 64
        ox, oy, interval, w, h, thick, sx, sy, elev = struct.unpack_from('<iiIIIiiii', b, o); o += 36
        cells = []
        for _ in range(w * h):
            cells.append(struct.unpack_from('<Iii', b, o)); o += 12
        parts.append(dict(ani=ani, section=sec, ox=ox, oy=oy, interval=interval, w=w, h=h,
                          sx=sx, sy=sy, cells=cells))
    return parts


def parse_wdb(d):
    """ini/c3.wdb : base binaire des .ini 3D des clients récents.
    Sections « MESH » (clé, nb de parties, parties × (mesh, texture, mixtex, options)) et
    « RSDB » (n × (id, décalage) puis chaînes : id → chemin du fichier)."""
    out, mesh = {}, []
    i = d.find(b'MESH')
    while i >= 0:
        (n,) = struct.unpack_from('<I', d, i + 4)
        o, recs, ok = i + 8, {}, n > 0
        for _ in range(n):
            if o + 8 > len(d):
                ok = False
                break
            key, parts = struct.unpack_from('<II', d, o)
            if not 0 < parts <= 8:
                ok = False
                break
            recs[key] = [struct.unpack_from('<2I', d, o + 8 + 16 * p) for p in range(parts)]
            o += 8 + 16 * parts
        if ok:
            mesh.append(recs)
        i = d.find(b'MESH', o if ok else i + 4)
    for name, probe in (('armor', 1130000), ('armet', 1111000), ('weapon', 410000), ('mount', 8010000)):
        out[name] = next((r for r in mesh if probe in r), {})
    j = d.find(b'RSDB')
    while j >= 0:
        (n,) = struct.unpack_from('<I', d, j + 4)
        recs = {}
        if 0 < n < 100000 and j + 8 + 8 * n <= len(d):
            for k in range(n):
                key, so = struct.unpack_from('<II', d, j + 8 + 8 * k)
                if not 0 < so < len(d) - j:
                    recs = {}
                    break
                e = d.find(b'\0', j + so)
                recs[key] = d[j + so:e].decode('latin1').replace('\\', '/')
        vals = list(recs.values())
        if vals and sum(v.lower().startswith('c3/effect') for v in vals) > len(vals) * .9:
            if len(recs) > len(out.get('eff', {})):
                out['eff'] = recs
        elif vals and sum(v.lower().startswith('c3/') for v in vals) > len(vals) * .9:
            kind = 'tex' if sum(v.lower().endswith('.dds') for v in vals) > len(vals) / 2 else 'obj'
            if len(recs) > len(out.get(kind, {})) and (kind == 'tex' or any(v.lower().startswith('c3/mesh') for v in vals)):
                out[kind] = recs
        j = d.find(b'RSDB', j + 8)
    # Section « EFFE » (3DEffect.ini) : nom[32], u16 nb, u32 delay/looptime/frameinterval/loopinterval,
    # f32 offsetx/y/z, 4 octets, puis nb × (u32 effectid, u32 textureid, f32 échelle, u8 asb, u8 adb, u16).
    k = d.find(b'EFFE')
    if k >= 0:
        (n,) = struct.unpack_from('<I', d, k + 4)
        o, eff = k + 8, {}
        for _ in range(n):
            name = d[o:o + 32].split(b'\0')[0].decode('latin1').lower()
            amount, delay, loop, frame, loopint = struct.unpack_from('<H4I', d, o + 32)
            ox, oy, oz = struct.unpack_from('<3f', d, o + 50)
            parts = []
            for p in range(amount):
                eid, tid, _, asb, adb = struct.unpack_from('<IIfBB', d, o + 66 + 16 * p)
                parts.append([eid, tid, asb, adb])
            eff[name] = [delay, loop, frame, loopint, round(ox), round(oy), round(oz), parts]
            o += 66 + 16 * amount
        out['effects'] = eff
    return out
