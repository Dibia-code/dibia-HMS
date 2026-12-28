"""Package the browser-only My Care build for a controlled Cloudflare Pages test."""
from pathlib import Path
from sys import argv
from zipfile import ZIP_DEFLATED, ZipFile

source, target = map(Path, argv[1:])
files = [f for f in source.rglob('*') if f.is_file()]
names = {f.relative_to(source).as_posix() for f in files}
if not {'index.html','sw.js','build-info.json'} <= names or not any(n.startswith('assets/MyCare-') for n in names):
    raise ValueError('Expected a My Care demo build')
if any(f.is_symlink() or f.stat().st_size > 25*1024**2 or f.suffix not in {'.js','.css','.html','.svg','.json','.woff2','.webmanifest','.webp','.png'} for f in files):
    raise ValueError('Unexpected or oversized asset')
if any(n.startswith(('functions/', 'api/', '_', '.')) or '/.' in n for n in names) or len(files)+6 > 1000:
    raise ValueError('Only static assets are allowed')
with ZipFile(target,'w',ZIP_DEFLATED) as z:
    for file in files:
        z.write(file, file.relative_to(source))
    # Pages serves extensionless HTML paths and canonicalises /index.html to /.
    for route in ('demo', 'demo/care', 'demohospital'):
        z.write(source / 'index.html', route + '.html')
    z.writestr('_redirects','/ /demo/care 302\n')
    z.writestr('404.html','<!doctype html><title>Dibia</title>Page unavailable')
    z.writestr('_headers',"""/*
  X-Robots-Tag: noindex, nofollow
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'
/sw.js
  Cache-Control: no-store
/build-info.json
  Cache-Control: no-store
""")
with ZipFile(target) as z:
    if z.testzip():
        raise ValueError('Corrupt archive')
    print(len(z.namelist()),'files,', target.stat().st_size,'bytes')
