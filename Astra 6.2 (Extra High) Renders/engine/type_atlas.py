"""Rasterize installed system fonts for the original scene renderer."""
from PIL import Image, ImageDraw, ImageFont
from pathlib import Path
import struct, sys
here=Path(sys.argv[1])
here.mkdir(exist_ok=True, parents=True)
stock=Path('/System/Library/Fonts')
faces=[('Avenir Next.ttc','Demi Bold'),('Supplemental/Baskerville.ttc','Italic'),('SFNSMono.ttf','Regular'),('Supplemental/DIN Condensed Bold.ttf','Bold'),('Supplemental/Baskerville.ttc','Regular'),('Avenir Next.ttc','Bold')]
atlas=Image.new('L',(4096,2048)); draw=ImageDraw.Draw(atlas); metrics=[];x=y=3;row=0
for file,style in faces:
    font=ImageFont.truetype(str(stock/file),96)
    for index in range(16):
        try: candidate=ImageFont.truetype(str(stock/file),96,index)
        except OSError: break
        if candidate.getname()[1].replace(' ','').lower()==style.replace(' ','').lower(): font=candidate;break
    for code in range(128):
        if not 32<=code<127: metrics.extend([0]*7);continue
        ch=chr(code); l,t,r,b=font.getbbox(ch,anchor='ls');w=r-l;h=b-t
        if x+w+4>4096:x=3;y+=row+5;row=0
        assert y+h<2048
        draw.text((x-l,y-t),ch,font=font,fill=255,anchor='ls')
        metrics.extend([x/4096,y/2048,w/96,h/96,l/96,-t/96,font.getlength(ch)/96]);x+=w+5;row=max(row,h)
(here/'font.raw').write_bytes(atlas.tobytes());(here/'font.metrics').write_bytes(struct.pack('<%df'%len(metrics),*metrics))

