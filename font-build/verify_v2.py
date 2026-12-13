import os
from fontTools.ttLib import TTFont
ROOT = os.environ.get('WS4KP_ROOT') or os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
S = os.environ.get('FONT_SRC', os.path.join(ROOT, 'server', 'fonts'))
D = os.environ.get('FONT_OUT', S)
if not S.endswith(os.sep):
    S += os.sep
if not D.endswith(os.sep):
    D += os.sep
T=set('Aacute Eacute Iacute Oacute Uacute Ntilde Udieresis aacute eacute iacute oacute uacute ntilde udieresis exclamdown questiondown'.split())
for fn in ['Star4000','Star4000 Extended','Star4000 Small','Star4000 Large Compressed','Star4000 Large']:
    o=TTFont(S+fn+'.ttf')
    for ext in ('ttf','woff2'):
        n=TTFont(f'{D}{fn}-v2.{ext}')
        go,gn=o['glyf'],n['glyf']; bad=[]
        assert o.getGlyphOrder()==n.getGlyphOrder()
        same=0
        for g in o.getGlyphOrder():
            if g in T: continue
            if go[g].compile(go)!=gn[g].compile(gn) or o['hmtx'][g]!=n['hmtx'][g]: bad.append(g)
            else: same+=1
        cm_same=o.getBestCmap()==n.getBestCmap()
        met=all(getattr(o['hhea'],a)==getattr(n['hhea'],a) for a in ('ascent','descent','lineGap')) and all(getattr(o['OS/2'],a)==getattr(n['OS/2'],a) for a in ('sTypoAscender','sTypoDescender','sTypoLineGap','usWinAscent','usWinDescent'))
        others=[t for t in o.keys() if t not in ('glyf','loca','hmtx','head','maxp','hhea','GlyphOrder','OS/2','post') and t in n and o[t].compile(o)!=n[t].compile(n)]
        # new glyphs non-empty & clipping vs hhea ascent
        emp=[g for g in T if gn[g].numberOfContours==0]
        print(f'{fn}-v2.{ext}: untouched glyphs identical={same} differing={bad} cmap_same={cm_same} vertical_metrics_same={met} changed_other_tables={others} empty_targets={emp} maxY={max(gn[g].yMax for g in T)}/hheaAsc={n["hhea"].ascent}/winAsc={n["OS/2"].usWinAscent}')
