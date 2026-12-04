# Imágenes cuadradas 1080x1080, una por producto del catálogo de WhatsApp.
# Uso: python3 scripts/catalogo-imagenes.py <carpeta_fuentes>  (Playfair Display e Inter)
# Lee media/catalogo/wa/items.json (lo genera scripts/catalogo-feed.mjs).
import sys, json
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageOps
D = sys.argv[1]
PF = D+'/Playfair_Display_wght_400_.ttf'; PFI = D+'/Playfair_Display_ital_wght_1_400_.ttf'
IN = D+'/Inter_wght_400_.ttf'; INM = D+'/Inter_wght_500_.ttf'
W = H = 1080; C = W//2
LINEAS = {
 'fabricas': ('FÁBRICAS DE PRODUCTIVIDAD', 'Hasta 60 horas de acompañamiento', ['knight', 'king']),
 'comercial': ('GESTIÓN COMERCIAL', 'Vender más', ['queen', 'knight', 'bishop', 'king', 'rook', 'pawn', 'queen']),
 'productividad': ('PRODUCTIVIDAD LABORAL', 'Producir mejor', ['rook', 'pawn', 'king', 'bishop', 'knight', 'queen']),
 'docencia': ('DOCENCIA · CIENCIAS ECONÓMICAS Y ADMINISTRATIVAS', 'Aprender para decidir', ['king', 'queen', 'bishop', 'knight', 'rook', 'pawn', 'queen']),
 'banca': ('BANCO AGRARIO DE COLOMBIA', 'Aplican términos y condiciones', ['bishop', 'king', 'rook', 'queen', 'pawn', 'knight']),
}
FPS = {'fps-comercial': 'Ventas basadas en datos', 'fps-productividad': 'Productividad que genera resultados'}
piezas = {n: Image.open(f'media/catalogo/{n}.webp').convert('RGB') for n in ['king','queen','bishop','knight','rook','pawn']}

def wrap(d, txt, font, maxw):
    lines, cur = [], ''
    for w in txt.split():
        t = (cur+' '+w).strip()
        if d.textlength(t, font=font) <= maxw: cur = t
        else: lines.append(cur); cur = w
    return lines + [cur]

def fondo():
    im = Image.new('RGB', (W, H), '#05080f')
    g = Image.new('L', (W, H), 0); gd = ImageDraw.Draw(g)
    for r in range(600, 0, -8): gd.ellipse((C-r, 360-r, C+r, 360+r), fill=int(64*(1-r/600)))
    im = Image.composite(Image.new('RGB', (W, H), '#2f7bff'), im, g.filter(ImageFilter.GaussianBlur(50)))
    d = ImageDraw.Draw(im, 'RGBA')
    for y in range(0, H, 72):
        for x in range(0, W, 72):
            if (x//72+y//72) % 2 == 0: d.rectangle((x, y, x+71, y+71), fill=(255, 255, 255, 3))
    return im

LOGO = Image.open('media/marca/logo-da-nombre-blanco.png').convert('RGBA')
def logo(im, h=96, top=34):
    l = LOGO.resize((int(LOGO.width*h/LOGO.height), h), Image.LANCZOS)
    im.paste(l, (C-l.width//2, top), l)

def pieza_en(im, p, ph=500, top=135):
    pw = int(p.width*ph/p.height); p = p.resize((pw, ph), Image.LANCZOS)
    m = Image.new('L', (pw, ph), 0); ImageDraw.Draw(m).ellipse((pw*0.22, ph*0.14, pw*0.78, ph*0.86), fill=235)
    im.paste(p, (C-pw//2, top), m.filter(ImageFilter.GaussianBlur(65)))

cont = {}
for it in json.load(open('media/catalogo/wa/items.json')):
    linea = it['linea']; kick, lema, orden = LINEAS[linea]
    i = cont.get(linea, 0); cont[linea] = i+1
    pieza = orden[i % len(orden)]
    im = fondo()
    p = piezas[pieza]
    if i % 2: p = ImageOps.mirror(p)
    ph = 500; pw = int(p.width*ph/p.height); p = p.resize((pw, ph), Image.LANCZOS)
    m = Image.new('L', (pw, ph), 0); ImageDraw.Draw(m).ellipse((pw*0.22, ph*0.14, pw*0.78, ph*0.86), fill=235)
    im.paste(p, (C-pw//2, 135), m.filter(ImageFilter.GaussianBlur(65)))
    d = ImageDraw.Draw(im, 'RGBA')
    logo(im)
    nombre = FPS.get(it['id'], it['nombre'])
    d.text((C, 668), kick, font=ImageFont.truetype(INM, 24), fill='#7fa6ff', anchor='mm')
    size = 70
    while True:
        ft = ImageFont.truetype(PF, size); ls = wrap(d, nombre, ft, 900)
        if len(ls) <= 2 or size <= 50: break
        size -= 4
    y = 745 if len(ls) == 1 else 720
    for k, l in enumerate(ls): d.text((C, y+k*int(size*1.12)), l, font=ft, fill='#eef3ff', anchor='mm')
    yl = y+(len(ls)-1)*int(size*1.12)+70
    d.line((C-50, yl, C+50, yl), fill='#2f7bff', width=3)
    d.text((C, yl+46), lema, font=ImageFont.truetype(PFI, 34), fill='#cfe0ff', anchor='mm')
    d.text((C, 1032), 'davidarteaga.co', font=ImageFont.truetype(INM, 20), fill='#97a4c0', anchor='mm')
    im.save(f"media/catalogo/wa/{it['id']}.jpg", quality=86, optimize=True)
print(sum(cont.values()), 'imágenes')

# Portadas de las tres colecciones del catálogo del 322
COL = [('1-consultoria-empresarial', 'king', 'PAQUETE 1 · EXTENSIONISMO Y ASESORÍA', 'Consultoría empresarial', 'Vender más y producir mejor'),
       ('2-gerencia-bancaria', 'bishop', 'PAQUETE 2 · BANCO AGRARIO', 'Gerencia bancaria', 'Aplican términos y condiciones'),
       ('3-docencia', 'knight', 'PAQUETE 3 · CIENCIAS ECONÓMICAS Y ADMINISTRATIVAS', 'Docencia', 'Conferencias y talleres')]
for slug, pz, kick, titulo, lema in COL:
    im = fondo(); pieza_en(im, piezas[pz]); logo(im)
    d = ImageDraw.Draw(im, 'RGBA')
    d.text((C, 668), kick, font=ImageFont.truetype(INM, 24), fill='#7fa6ff', anchor='mm')
    d.text((C, 745), titulo, font=ImageFont.truetype(PF, 76), fill='#eef3ff', anchor='mm')
    d.line((C-50, 815, C+50, 815), fill='#2f7bff', width=3)
    d.text((C, 861), lema, font=ImageFont.truetype(PFI, 34), fill='#cfe0ff', anchor='mm')
    d.text((C, 1032), 'davidarteaga.co', font=ImageFont.truetype(INM, 20), fill='#97a4c0', anchor='mm')
    im.save(f'media/catalogo/wa/coleccion-{slug}.jpg', quality=86, optimize=True)
print(len(COL), 'portadas de colección')
