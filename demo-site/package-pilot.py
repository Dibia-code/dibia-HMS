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
if any(n.startswith(('functions/', 'api/', '_', '.')) or '/.' in n for n in names) or len(files)+8 > 1000:
    raise ValueError('Only static assets are allowed')
with ZipFile(target,'w',ZIP_DEFLATED) as z:
    for file in files:
        z.write(file, file.relative_to(source))
    # Pages serves extensionless HTML paths and canonicalises /index.html to /.
    for route in ('demo', 'demo/care', 'demohospital'):
        z.write(source / 'index.html', route + '.html')
    signs = sorted(n for n in names if n.startswith(('station-', 'sample-')) and n.endswith('.svg') and n[:-4].replace('-','').isalpha())
    items = ''.join(f'<article><a href="/{n}"><img src="/{n}" alt=""><br>{n[:-4].split("-")[-1].title()}</a> · <a download href="/{n}">Download</a></article>' for n in signs)
    z.writestr('signs.html', """<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Dibia · Station signs and cards</title><style>body{margin:5%;font:17px system-ui;color:#112750}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr));gap:22px}article{padding:16px;border:1px solid #ccd5df;border-radius:16px}img{width:100%;height:260px;object-fit:contain}a{color:#184984}</style>
<a href="/demo">Staff demo</a> · <a href="/demo/care">My Care</a><h1>Station signs and cards</h1>
<p>Open a sign to print it. These samples are for practice only.</p><main>""" + items + '</main></html>')
    z.write(source / 'index.html', 'demo/rounds.html')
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
