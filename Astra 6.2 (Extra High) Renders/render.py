#!/usr/bin/env python3
"""Rebuild any of the ten films. Requires macOS, Apple Metal, clang++, FFmpeg, Pillow and NumPy."""
import argparse, hashlib, os, subprocess as sp, sys, tempfile
from pathlib import Path
from engine.sound import write_score
ROOT=Path(__file__).resolve().parent
POSTERS=[11.9,10.65,11.4,11.6,9.65,11.8,12.9,11.9,10.7,8.9]
def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('entries',type=int,nargs='*',help='Style numbers 1–10; default is all.')
    parser.add_argument('--width',type=int,default=1920)
    args=parser.parse_args()
    if args.width%32:parser.error('Width must be divisible by 32 for 16:9 H.264.')
    numbers=args.entries or list(range(1,11))
    if any(x not in range(1,11) for x in numbers):parser.error('Style numbers run from 1 through 10.')
    os.chdir(ROOT)
    cache=Path(tempfile.gettempdir())/('astra62-small-hours-'+hashlib.sha256(str(ROOT).encode()).hexdigest()[:10]);cache.mkdir(exist_ok=True)
    exe=cache/'projector';sources=[ROOT/'engine/projector.mm',ROOT/'engine/form.hpp',*ROOT.glob('[0-9][0-9]-*/scene.hpp')]
    if not exe.exists() or any(p.stat().st_mtime>exe.stat().st_mtime for p in sources):
        sp.run(['clang++','-std=c++17','-O2','-fobjc-arc','-framework','Foundation','-framework','Metal','-framework','MetalPerformanceShaders',str(sources[0]),'-o',str(exe)],check=True)
    if not (cache/'font.raw').exists() or (ROOT/'engine/type_atlas.py').stat().st_mtime>(cache/'font.raw').stat().st_mtime:
        sp.run([sys.executable,'engine/type_atlas.py',str(cache)],check=True)
    width=args.width;height=width*9//16
    for number in numbers:
        folder=next(ROOT.glob(f'{number:02d}-*'));out=folder/'renders';out.mkdir(exist_ok=True)
        wav=cache/(folder.name+'.wav');write_score(folder,wav)
        movie=out/(folder.name+'.mp4');print('Rendering',folder.name,flush=True)
        with tempfile.TemporaryDirectory(dir=out) as stage:
            stage=Path(stage);pending=stage/movie.name
            renderer=sp.Popen([str(exe),str(number),str(width),str(height),'0','450','30',str(cache)],stdout=sp.PIPE)
            try:
                sp.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-f','rawvideo','-pixel_format','bgra','-video_size',f'{width}x{height}','-framerate','30','-i','pipe:0','-i',str(wav),'-map','0:v','-map','1:a','-vf','scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p','-c:v','libx264','-preset','veryfast','-crf','17','-threads','4','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-c:a','aac','-b:a','192k','-movflags','+faststart','-metadata','artist=Astra 6.2','-metadata',f'title={folder.name}',str(pending)],stdin=renderer.stdout,check=True)
            finally:
                renderer.stdout.close();returncode=renderer.wait()
            if returncode:raise RuntimeError(f'Renderer exited with {returncode}')
            sp.run(['ffmpeg','-v','error','-y','-ss',str(POSTERS[number-1]),'-i',str(pending),'-frames:v','1','-q:v','2',str(stage/'poster.jpg')],check=True)
            (stage/'poster.jpg').replace(out/'poster.jpg');pending.replace(movie)
        print('Finished',movie,flush=True)
if __name__=='__main__':main()

