"""Download the official Conquer Online 5156 client + patches from the TQ Digital
Games Archive (archive.org) and assemble an English 5187 client.

Usage: python3 build_client.py <work_dir> <unrar-sfx.mjs>
Result: <work_dir>/client/App_Executables (patched to 5187)
"""
import os
import shutil
import subprocess
import sys
import tempfile
import urllib.request

work, unrar = sys.argv[1], sys.argv[2]
os.makedirs(work, exist_ok=True)
CLIENT = 'https://archive.org/download/conquer-online-v5156/Conquer_v5156.exe'
PATCHES = 'https://archive.org/download/conquer-patches-5000-5999/enzf_5000_5999.rar'
WANTED = [f'{i}.exe' for i in range(5157, 5188)]


def fetch(url, dst):
    if os.path.exists(dst) and os.path.getsize(dst) > 1_000_000:
        return
    print('téléchargement', url, flush=True)
    urllib.request.urlretrieve(url, dst + '.part')
    os.replace(dst + '.part', dst)


exe = os.path.join(work, 'Conquer_v5156.exe')
rar = os.path.join(work, 'enzf_5000_5999.rar')
fetch(CLIENT, exe)
fetch(PATCHES, rar)

# 1. InstallShield 12 setup: plain overlay after the PE sections = [name\0 path\0 version\0 size\0 data]*
import pefile  # noqa: E402

pe = pefile.PE(exe, fast_load=True)
overlay = max(s.PointerToRawData + s.SizeOfRawData for s in pe.sections)
with open(exe, 'rb') as f:
    data = f.read()
disk = os.path.join(work, 'is')
pos = overlay
while pos < len(data):
    parts = []
    for _ in range(4):
        end = data.index(b'\0', pos)
        parts.append(data[pos:end].decode('latin1'))
        pos = end + 1
    _, path, _, size = parts
    out = os.path.join(disk, path.replace('\\', '/'))
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, 'wb') as f:
        f.write(data[pos:pos + int(size)])
    pos += int(size)
del data

client = os.path.join(work, 'client')
if not os.path.isdir(os.path.join(client, 'App_Executables')):
    subprocess.run(['unshield', '-d', client, 'x', os.path.join(disk, 'Disk1', 'data1.cab')], check=True, stdout=subprocess.DEVNULL)
root = os.path.join(client, 'App_Executables')

# 2. Patches 5157..5187 (WinRAR SFX inside a RAR5 archive with a large dictionary).
patches = os.path.join(work, 'patches')
os.makedirs(patches, exist_ok=True)
extract = f"""
import {{ createExtractorFromFile }} from 'node-unrar-js';
const ex = await createExtractorFromFile({{ filepath: {rar!r}, targetPath: {patches!r} }});
const want = new Set({WANTED!r});
for (const f of ex.extract({{ files: (h) => want.has(h.name) }}).files) console.log(f.fileHeader.name);
"""
script = os.path.join(os.path.dirname(unrar), '_extract_patches.mjs')
with open(script, 'w') as f:
    f.write(extract)
subprocess.run(['node', script], check=True, cwd=os.path.dirname(unrar))


def resolve(rel):
    cur = root
    for part in rel.replace('\\', '/').split('/'):
        names = {n.lower(): n for n in os.listdir(cur)} if os.path.isdir(cur) else {}
        cur = os.path.join(cur, names.get(part.lower(), part))
    return cur


for name in sorted(os.listdir(patches)):
    tmp = tempfile.mkdtemp()
    subprocess.run(['node', unrar, os.path.join(patches, name), tmp], check=True, stdout=subprocess.DEVNULL, cwd=os.path.dirname(unrar))
    for d, _, files in os.walk(tmp):
        for fn in files:
            src = os.path.join(d, fn)
            dst = resolve(os.path.relpath(src, tmp))
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            shutil.copy2(src, dst)
    shutil.rmtree(tmp)
    print('patch', name, flush=True)

with open(os.path.join(root, 'version.dat')) as f:
    print('client prêt, version', f.read().strip())
