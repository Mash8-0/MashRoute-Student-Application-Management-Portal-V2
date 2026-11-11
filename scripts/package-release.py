#!/usr/bin/env python3
"""Explicit source manifest. Never walks uploads, dependencies, secrets or generated QA."""
import hashlib, json, pathlib, sys, zipfile
root=pathlib.Path(__file__).resolve().parents[1]
include_dirs=['backend/src','backend/prisma/migrations','backend/prisma/bootstrap','backend/scripts','backend/assets','backend/test','backend/tests','frontend/src','frontend/public','frontend/tests','deploy','scripts']
include_files=['backend/package.json','backend/package-lock.json','backend/prisma/schema.prisma','backend/prisma/seed.js','backend/.env.example','backend/.env.production.example','frontend/package.json','frontend/package-lock.json','frontend/index.html','frontend/vite.config.js','frontend/tailwind.config.js','frontend/postcss.config.js','frontend/.eslintrc.cjs','frontend/.eslintignore','frontend/playwright.config.js','frontend/playwright.profile.config.js','frontend/playwright.applications.config.js','frontend/playwright.experience.config.js','frontend/playwright.finance.config.js','frontend/.env.example','README.md','CLEANUP_REPORT.md','DEPLOY-HOSTINGER.md','.gitignore','docs/IMPLEMENTATION_BASELINE.json','start.sh']
files=set()
for p in (root/'frontend').glob('playwright.*.config.js'):
 if p.is_file():files.add(p)
for rel in include_dirs:
 p=root/rel
 if p.exists():
  for f in p.rglob('*'):
   if f.is_file() and not f.is_symlink() and not any(part in ['node_modules','.DS_Store','__pycache__','test-results','playwright-report','uploads','logs'] for part in f.relative_to(root).parts):files.add(f)
for rel in include_files:
 p=root/rel
 if p.is_file():files.add(p)
for p in (root/'docs').glob('*.md'):files.add(p)
# Bootstrap artifacts are only for a verified empty database; retain, never execute during upgrade.
for p in (root/'backend/prisma').glob('*.sql'):files.add(p)
for p in (root/'backend/prisma').glob('*.prisma'):files.add(p)
manifest={str(p.relative_to(root)):{'sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'bytes':p.stat().st_size} for p in sorted(files)}
out=pathlib.Path(sys.argv[1] if len(sys.argv)>1 else root/'output/releases/mashroute-v2-source.zip').resolve();out.parent.mkdir(parents=True,exist_ok=True)
with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED) as z:
 for rel in manifest:z.write(root/rel,rel)
 z.writestr('SOURCE_MANIFEST.json',json.dumps(manifest,indent=2)+'\n')
digest=hashlib.sha256(out.read_bytes()).hexdigest();out.with_suffix('.zip.sha256').write_text(f'{digest}  {out.name}\n')
print(json.dumps({'archive':str(out),'files':len(manifest),'bytes':out.stat().st_size,'sha256':digest},indent=2))
