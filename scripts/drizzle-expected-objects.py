import re, sys, glob, os
# Erzeugt die VALUES-Liste für scripts/drizzle-objects-check.sql:
#   python3 scripts/drizzle-expected-objects.py drizzle/migrations
files = sorted(glob.glob(sys.argv[1] + '/*.sql'))
ident = r'"?([A-Za-z_][A-Za-z0-9_]*)"?'
qual = r'(?:public\.)?' + ident
objs = {}   # (kind, name, table) -> migration
def add(k, n, t, f): objs[(k, n.lower() if k!='policy' else n, (t or '').lower())] = f
def drop(k, n, t=''):
    for key in list(objs):
        if key[0]==k and key[1].lower()==n.lower() and (not t or key[2]==t.lower()): del objs[key]
for f in files:
    mig = os.path.basename(f)
    s = open(f, encoding='utf-8', errors='replace').read()
    s = re.sub(r'--[^\n]*', '', s)
    # Bodies of functions/DO blocks contain SQL text too; strip $$...$$ bodies for DDL detection
    body_free = re.sub(r'\$([A-Za-z_]*)\$.*?\$\1\$', ' ', s, flags=re.S)
    # DO-Blöcke (nicht Funktionskörper) enthalten oft CREATE POLICY/TRIGGER: zusätzlich durchsuchen
    do_bodies = ' '.join(m.group(2) for m in re.finditer(r'(?is)\bdo\s+\$([A-Za-z_]*)\$(.*?)\$\1\$', s))
    scan = body_free + ' ' + do_bodies
    for m in re.finditer(r'(?is)\b(create|drop)\s+(?:or\s+replace\s+)?(table|function|procedure|trigger|policy|index|unique\s+index|type|view)\s+(?:concurrently\s+)?(?:if\s+(?:not\s+)?exists\s+)?(' + r'"[^"]+"|(?:"?public"?\.)?"?[A-Za-z_][A-Za-z0-9_]*"?' + r')(.{0,200})', scan):
        op, kind, name, rest = m.group(1).lower(), re.sub(r'\s+',' ',m.group(2).lower()), m.group(3), m.group(4)
        if kind == 'unique index': kind = 'index'
        if kind == 'procedure': kind = 'function'
        nm = re.match(r'(?:"?([A-Za-z_][A-Za-z0-9_]*)"?\.)?"?([^"]+)"?$', name)
        if nm and nm.group(1) and nm.group(1).lower() != 'public': continue
        name = nm.group(2) if nm else name.strip('"')
        tbl = ''
        if kind in ('trigger', 'policy'):
            mm = re.search(r'(?is)\bon\s+(?:only\s+)?(?:"?([A-Za-z_][A-Za-z0-9_]*)"?\.)?"?([A-Za-z_][A-Za-z0-9_]*)"?', rest)
            if not mm or (mm.group(1) and mm.group(1).lower() != 'public'): continue
            if rest[mm.end():mm.end()+1] in ('%', '.'): continue  # dynamisches SQL / anderes Schema
            tbl = mm.group(2)
        if kind == 'index':
            mm = re.search(r'(?is)\bon\s+(?:only\s+)?(?:"?([A-Za-z_][A-Za-z0-9_]*)"?\.)?"?([A-Za-z_][A-Za-z0-9_]*)"?', rest)
            if mm and mm.group(1) and mm.group(1).lower() != 'public': continue
            if mm: tbl = mm.group(2)
        if op == 'create': add(kind, name, tbl, mig)
        else: drop(kind, name, tbl)
    for m in re.finditer(r'(?is)\balter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?' + qual + r'\s+(.*?);', body_free):
        t, rest = m.group(1), m.group(2)
        for c in re.finditer(r'(?is)\badd\s+column\s+(?:if\s+not\s+exists\s+)?' + ident, rest): add('column', c.group(1), t, mig)
        for c in re.finditer(r'(?is)\bdrop\s+column\s+(?:if\s+exists\s+)?' + ident, rest): drop('column', c.group(1), t)
    for m in re.finditer(r'(?is)\balter\s+table\s+(?:if\s+exists\s+)?' + qual + r'\s+rename\s+to\s+' + ident, body_free):
        drop('table', m.group(1))
from collections import Counter
print(Counter(k[0] for k in objs), file=sys.stderr)
rows = []
for (k, n, t), mig in sorted(objs.items(), key=lambda x: (x[1], x[0])):
    q = lambda x: "'" + x.replace("'", "''") + "'"
    rows.append(f"({q(k)},{q(n)},{q(t)},{q(mig)})")
print("WITH expected(kind, name, tbl, migration) AS (VALUES\n  " + ",\n  ".join(rows) + "\n)")
