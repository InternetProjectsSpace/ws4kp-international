#!/usr/bin/env python3
"""Build Star4000 v2 fonts: fill the empty Spanish placeholder glyphs
(Á É Í Ó Ú Ñ Ü á é í ó ú ñ ü ¡ ¿) using each font's OWN grave / tilde / i-dot shapes.
Every other glyph is untouched."""
import sys, os, copy
from fontTools.ttLib import TTFont
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.recordingPen import RecordingPen
from fontTools.pens.reverseContourPen import ReverseContourPen
from fontTools.pens.boundsPen import BoundsPen

ROOT = os.environ.get('WS4KP_ROOT') or os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
SRC = os.environ.get('FONT_SRC', os.path.join(ROOT, 'server', 'fonts'))
OUT = os.environ.get('FONT_OUT', SRC)
if not SRC.endswith(os.sep):
    SRC += os.sep
if not OUT.endswith(os.sep):
    OUT += os.sep

TARGETS = dict(zip('ÁÉÍÓÚÑÜáéíóúñü¡¿',
  'Aacute Eacute Iacute Oacute Uacute Ntilde Udieresis aacute eacute iacute oacute uacute ntilde udieresis exclamdown questiondown'.split()))

# per-font vertical placement (font units, 2048 upm).  lc_* = lowercase, uc_* = capitals
# acute/grave bottom y, tilde bottom y, dieresis-dot bottom y, accent height for caps (squash factor), dot height
CFG = {
 'Star4000':      dict(lc_ac=1249, uc_ac=1531, uc_scale=0.925, lc_til=1250, uc_til=1531, lc_dot=1266, uc_dot=1531, dot_h=None, dot_w=191, dot_gap=170, til_max=826),
 'Star4000 Extended': dict(lc_ac=1249, uc_ac=1531, uc_scale=0.925, lc_til=1250, uc_til=1531, lc_dot=1266, uc_dot=1531, dot_h=None, dot_w=191, dot_gap=170, til_max=967),
 'Star4000 Large': dict(lc_ac=1500, uc_ac=1964, uc_scale=0.9, lc_til=1490, uc_til=1964, lc_dot=1500, uc_dot=1964, dot_h=211, dot_w=183, dot_gap=150, til_max=828),
 'Star4000 Small':dict(lc_ac=888,  uc_ac=888,  uc_scale=1.0,   lc_til=888,  uc_til=888,  lc_dot=888,  uc_dot=888,  dot_h=128,  dot_w=191, dot_gap=170, til_max=826),
 'Star4000 Large Compressed': dict(lc_ac=1894, uc_ac=2315, uc_scale=0.86, lc_til=1894, uc_til=2315, lc_dot=1982, uc_dot=2315, dot_h=None, dot_w=191, dot_gap=170, til_max=826),
}

def outline(gs, name):
    p = RecordingPen(); gs[name].draw(p); return p.value

def contours(rec):
    cs=[]; cur=[]
    for op,args in rec:
        cur.append((op,args))
        if op in ('closePath','endPath'): cs.append(cur); cur=[]
    return cs

def bounds_of(gs, rec):
    bp = BoundsPen(gs)
    for op,args in rec: getattr(bp,op)(*args)
    return bp.bounds

def replay(rec, pen):
    for op,args in rec: getattr(pen,op)(*args)

def transform_rec(rec, fn_pt, flip):
    """apply point mapping fn_pt to recorded outline; flip=True reverses orientation"""
    out=RecordingPen()
    for op,args in rec:
        getattr(out,op)(*[ (fn_pt(*a) if a is not None else None) for a in args])
    if flip:
        rp=RecordingPen(); r=ReverseContourPen(rp); replay(out.value,r); return rp.value
    return out.value

def build(fontname):
    cfg = CFG[fontname]
    t = TTFont(SRC+fontname+'.ttf')
    gs = t.getGlyphSet(); cm = t.getBestCmap(); glyf=t['glyf']; hmtx=t['hmtx']
    nm = lambda c: cm[ord(c)]
    capH = glyf['H'].yMax
    grave = outline(gs,'grave'); gb = bounds_of(gs,grave)           # native accent shape
    tilde = outline(gs,'asciitilde'); tb = bounds_of(gs,tilde)
    # i-dot (or synthesised for Small, which has no dotted i)
    if cfg['dot_h'] is None:
        ics = contours(outline(gs,'i'))
        dots = [c for c in ics if bounds_of(gs,c)[1] > 0.7*capH]
        assert len(dots)==1
        db = bounds_of(gs,dots[0]); dot_w = db[2]-db[0]; dot_h = db[3]-db[1]
    else:
        dot_w = cfg['dot_w']; dot_h = cfg['dot_h']

    def acute_for(cx, bottom, vscale):
        # acute = horizontal mirror of the font's own grave; recentre on cx, set bottom, squash vscale
        gcx = (gb[0]+gb[2])/2
        fn = lambda x,y: (round(cx + (gcx - x)), round(bottom + (y-gb[1])*vscale))
        return transform_rec(grave, fn, flip=True)
    def tilde_for(cx, bottom, gw):
        w = max(min(cfg['til_max'], gw*0.92), 560)
        sx = w/(tb[2]-tb[0]); tcx=(tb[0]+tb[2])/2
        fn = lambda x,y: (round(cx + (x-tcx)*sx), round(bottom + (y-tb[1])))
        return transform_rec(tilde, fn, flip=False)
    def dots_for(cx, bottom, vscale=1.0):
        h = round(dot_h*vscale)
        res=[]
        for sgn in (-1,1):
            x0 = round(cx + sgn*(cfg['dot_gap']/2 + (dot_w/2 if sgn>0 else dot_w/2)) - dot_w/2) if False else None
        step = cfg['dot_gap'] + dot_w
        for k in (-0.5,0.5):
            xc = cx + k*step
            l=round(xc-dot_w/2); r=l+round(dot_w); b=bottom; tp=bottom+h
            # clockwise like the font's own contours
            res += [('moveTo',[(l,b)]),('lineTo',[(l,tp)]),('lineTo',[(r,tp)]),('lineTo',[(r,b)]),('closePath',[])]
        return res

    base_for = {}
    report=[]
    def put(ch, rec_list, adv_from=None):
        g = nm(ch); pen = TTGlyphPen(gs)
        for rec in rec_list: replay(rec, pen)
        glyph = pen.glyph(); glyf[g] = glyph
        glyph.recalcBounds(glyf)
        adv = hmtx[nm(adv_from)][0] if adv_from else hmtx[g][0]   # placeholder advance -> advance of its base glyph
        hmtx[g] = (adv, glyph.xMin)
        report.append((ch,g,adv,glyph.xMin,glyph.yMin,glyph.xMax,glyph.yMax))

    spec = {'Á':('A','acute'),'É':('E','acute'),'Í':('I','acute'),'Ó':('O','acute'),'Ú':('U','acute'),
            'Ñ':('N','tilde'),'Ü':('U','dot'),
            'á':('a','acute'),'é':('e','acute'),'í':('i','acute'),'ó':('o','acute'),'ú':('u','acute'),
            'ñ':('n','tilde'),'ü':('u','dot')}
    for ch,(b,acc) in spec.items():
        upper = ch.isupper()
        recs = outline(gs, nm(b))
        if ch=='í' and fontname!='Star4000 Small':
            cs = contours(recs)
            stem = [c for c in cs if bounds_of(gs,c)[1] <= 0]   # drop the dot contour => dotless i
            recs = [op for c in stem for op in c]
        bb = bounds_of(gs, recs)
        cx = (bb[0]+bb[2])/2; gw = bb[2]-bb[0]
        vs = cfg['uc_scale'] if upper else 1.0
        if acc=='acute':
            a = acute_for(cx + 0, cfg['uc_ac'] if upper else cfg['lc_ac'], vs)
        elif acc=='tilde':
            a = tilde_for(cx, cfg['uc_til'] if upper else cfg['lc_til'], gw)
        else:
            a = dots_for(cx, cfg['uc_dot'] if upper else cfg['lc_dot'], vs if fontname.endswith('Compressed') else 1.0)
        put(ch, [recs, a], adv_from=b)

    # inverted punctuation: 180 degree rotation
    for ch, src, tgt_top in (('¡','exclam',None),('¿','question','cap')):
        rec = outline(gs, src); b = bounds_of(gs, rec)
        cxs = b[0]+b[2]; cys = b[1]+b[3]
        shift = 0 if tgt_top is None else -(b[3]-capH)   # sit dot top on cap height; hook overshoots below baseline like ? overshoots above
        rot = transform_rec(rec, lambda x,y:(cxs-x, cys-y+shift), flip=False)  # point reflection keeps orientation
        put(ch,[rot], adv_from={'¡':'!','¿':'?'}[ch])
    return t, report

def verify(orig, new):
    """every non-target glyph must be identical: outline, advance, lsb, cmap"""
    go,gn = orig['glyf'], new['glyf']
    tgt=set(TARGETS.values()); bad=[]
    assert orig.getGlyphOrder()==new.getGlyphOrder()
    for g in orig.getGlyphOrder():
        if g in tgt: continue
        if go[g].compile(go)!=gn[g].compile(gn): bad.append(('glyf',g))
        if orig['hmtx'][g]!=new['hmtx'][g]: bad.append(('hmtx',g))
    assert orig.getBestCmap()==new.getBestCmap(), 'cmap'
    for tb in ('hhea','OS/2','post','name','gasp','head'):
        if tb in orig and tb!='head':
            a=orig[tb].compile(orig) if tb!='hhea' else None
    return bad

if __name__=='__main__':
    for fn in CFG:
        t, rep = build(fn)
        for tag in ('ttf','woff2'):
            t.flavor = None if tag=='ttf' else 'woff2'
            t.save(f'{OUT}{fn}-v2.{tag}')
        print(fn)
        for r in rep: print('  ',*r)
