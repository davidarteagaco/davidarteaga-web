import sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter
D,R=sys.argv[1],sys.argv[2]
PF=D+'/Playfair_Display_wght_400_.ttf'; PFI=D+'/Playfair_Display_ital_wght_1_400_.ttf'; IN=D+'/Inter_wght_400_.ttf'; INM=D+'/Inter_wght_500_.ttf'
W=H=1080
cards=[
 ('banca','bishop','BANCO AGRARIO DE COLOMBIA','Crédito para','hacer crecer tu negocio.','Pyme · Vivienda · Personas'),
 ('comercial','queen','GESTIÓN COMERCIAL','Más clientes,','mejores ventas.','Estrategia, indicadores y ejecución'),
 ('productividad','rook','PRODUCTIVIDAD LABORAL','Producir mejor','con el equipo que tienes.','Roles, cargas, incentivos y desempeño'),
 ('fabricas','knight','FÁBRICAS DE PRODUCTIVIDAD','Hasta 60 horas','de acompañamiento experto.','Gestión Comercial · Productividad Laboral'),
]
C=W//2
for name,piece,kick,t1,t2,sub in cards:
    im=Image.new('RGB',(W,H),'#05080f')
    g=Image.new('L',(W,H),0); gd=ImageDraw.Draw(g)
    for r in range(600,0,-8): gd.ellipse((C-r,380-r,C+r,380+r),fill=int(70*(1-r/600)))
    im=Image.composite(Image.new('RGB',(W,H),'#2f7bff'),im,g.filter(ImageFilter.GaussianBlur(50)))
    d=ImageDraw.Draw(im,'RGBA')
    for y in range(0,H,72):
        for x in range(0,W,72):
            if (x//72+y//72)%2==0: d.rectangle((x,y,x+71,y+71),fill=(255,255,255,3))
    p=Image.open(f'{R}/media/catalogo/{piece}.webp').convert('RGB')
    ph=560; pw=int(p.width*ph/p.height); p=p.resize((pw,ph),Image.LANCZOS)
    m=Image.new('L',(pw,ph),0); md=ImageDraw.Draw(m)
    md.ellipse((pw*0.22,ph*0.14,pw*0.78,ph*0.86),fill=235)
    m=m.filter(ImageFilter.GaussianBlur(70))
    im.paste(p,(C-pw//2,130),m)
    d=ImageDraw.Draw(im,'RGBA')
    fn=ImageFont.truetype(PF,30); txt='David Arteaga®'; tw=d.textlength(txt,font=fn)
    x0=C-(60+16+tw)/2
    d.rounded_rectangle((x0,56,x0+60,116),radius=14,outline=(127,166,255,170),width=2)
    d.text((x0+30,86),'DA',font=ImageFont.truetype(PF,30),fill='#eef3ff',anchor='mm')
    d.text((x0+76,86),txt,font=fn,fill='#eef3ff',anchor='lm')
    d.text((C,700),kick,font=ImageFont.truetype(INM,24),fill='#7fa6ff',anchor='mm')
    d.text((C,775),t1,font=ImageFont.truetype(PF,72),fill='#eef3ff',anchor='mm')
    f2=ImageFont.truetype(PFI,58)
    while d.textlength(t2,font=f2)>960: f2=ImageFont.truetype(PFI,f2.size-2)
    d.text((C,855),t2,font=f2,fill='#cfe0ff',anchor='mm')
    d.line((C-50,920,C+50,920),fill='#2f7bff',width=3)
    d.text((C,960),sub,font=ImageFont.truetype(IN,26),fill='#97a4c0',anchor='mm')
    d.text((C,1030),'davidarteaga.co',font=ImageFont.truetype(INM,20),fill='#97a4c0',anchor='mm')
    im.save(f'{R}/media/catalogo/wa/{name}.jpg',quality=86,optimize=True)
    print(name)
