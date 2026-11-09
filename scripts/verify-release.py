#!/usr/bin/env python3
import hashlib,json,pathlib
root=pathlib.Path(__file__).resolve().parents[1]
manifest=json.loads((root/'SOURCE_MANIFEST.json').read_text())
for rel,expected in manifest.items():
 p=(root/rel).resolve()
 if not p.is_relative_to(root) or not p.is_file() or hashlib.sha256(p.read_bytes()).hexdigest()!=expected['sha256']:raise SystemExit('Release verification failed: '+rel)
print('Reviewed source manifest verified.')
