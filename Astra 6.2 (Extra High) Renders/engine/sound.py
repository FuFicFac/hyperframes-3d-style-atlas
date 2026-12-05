"""Original stereo oscillator and foley score. All frequencies and events are generated locally."""
import math, wave, runpy
from pathlib import Path
import numpy as np
RATE=48000
class Sound:
    def __init__(self,seed):
        self.mix=np.zeros((RATE*15,2),np.float64)
        self.rng=np.random.default_rng(seed)
    def add(self,at,sig,vol,pan=0):
        start=round(at*RATE);skip=max(0,-start);start=max(start,0);n=min(len(sig)-skip,len(self.mix)-start)
        if n<=0:return
        gains=np.array([math.sqrt((1-pan)*.5),math.sqrt((1+pan)*.5)])
        self.mix[start:start+n]+=sig[skip:skip+n,None]*gains*vol
    def tone(self,t,note,dur,amp=.16,voice='felt',pan=0):
        x=np.arange(max(1,round(dur*RATE)))/RATE;f=440*2**((note-69)/12);ph=2*np.pi*f*x
        if voice=='felt':w=(np.sin(ph)+.33*np.sin(2*ph+.08)+.14*np.sin(3.01*ph)) * np.exp(-x*(2.4+1.5/dur));attack=.012
        elif voice=='bell':w=(np.sin(ph)+.35*np.sin(2.40*ph)*np.exp(-6*x)+.18*np.sin(3.82*ph)*np.exp(-9*x))*np.exp(-2.8*x/dur);attack=.005
        elif voice=='reed':w=np.sin(ph+.35*np.sin(2*np.pi*4.5*x))+.21*np.sin(3*ph)+.08*np.sin(4*ph);attack=.12
        elif voice=='chip':w=(np.sin(ph)+.28*np.sin(3*ph)+.10*np.sin(5*ph)) * np.exp(-3*x/dur);attack=.003
        else:w=np.sin(ph+.20*np.sin(2*np.pi*3.4*x))+.32*np.sin(2*ph+.06*np.sin(2*np.pi*2.4*x))+.13*np.sin(ph*1.006);attack=.35
        env=np.minimum(1,x/attack)*np.minimum(1,np.maximum(dur-x,0)/min(.22,dur*.30))
        self.add(t,w*env,amp,pan)
    def fx(self,t,kind,dur,amp=.16,pitch=1,pan=0):
        x=np.arange(max(12,round(dur*RATE)))/RATE;n=self.rng.normal(0,1,len(x));tau=2*np.pi
        soft=np.convolve(n,np.ones(19)/19,'same');dark=np.convolve(n,np.ones(71)/71,'same')
        if kind=='paper':w=(soft*1.8+.26*(n-soft))*(.36+.64*np.sin(x*155+1.6*np.sin(x*67))**2)*np.sin(np.pi*x/dur)**1.1
        elif kind=='clack':w=(np.sin(tau*630*pitch*x)*.41+np.sin(tau*1135*pitch*x)*.23+.72*n)*np.exp(-x*65/dur*.09)
        elif kind=='thump':w=(np.sin(tau*(47*pitch*x+1.2*(1-np.exp(-15*x))))+.16*soft)*np.exp(-5*x/dur)
        elif kind=='squish':w=(np.sin(tau*(88*pitch*x+2.8*(1-np.exp(-19*x))))+.4*soft)*np.sin(np.pi*(x/dur)**.63)**2
        elif kind=='motor':w=(np.sin(tau*(62*pitch*x+12*x*x))+.25*np.sin(tau*135*pitch*x)+.24*soft)*np.sin(np.pi*x/dur)**.7
        elif kind=='electric':w=(.41*np.sin(tau*120*x)+.43*np.sin(tau*240*x)+.50*(n-soft))*(.57+.43*np.sign(np.sin(x*64+1.3*np.sin(x*87))))*np.exp(-1.7*x/dur)
        elif kind=='air':w=dark*3*np.sin(np.pi*x/dur)**1.3
        else:w=(soft+.12*n)*np.sin(np.pi*x/dur)**.6
        self.add(t,w*np.minimum(1,x/.003)*np.minimum(1,(dur-x)/.009),amp,pan)
    def phrase(self,notes,voice='felt',amp=.14):
        for t,n,d,p in notes:self.tone(t,n,d,amp,voice,p)
    def save(self,path):
        wet=self.mix.copy()
        for sec,db in [(.067,.105),(.117,.071),(.196,.052),(.287,.027)]:
            j=round(RATE*sec);wet[j:]+=self.mix[:-j,::-1]*db
        x=np.arange(len(wet))/RATE;wet*=np.minimum(1,x/.09)[:,None]*np.minimum(1,(15-x)/.43)[:,None]
        rms=np.sqrt(np.mean(wet**2));gain=min(.86/(np.max(np.abs(wet))+1e-8),.097/(rms+1e-8));wet*=gain
        with wave.open(str(path),'wb') as w:
            w.setnchannels(2);w.setsampwidth(2);w.setframerate(RATE);w.writeframes((np.clip(wet,-1,1)*32767).astype('<i2').tobytes())
def write_score(folder,output):
    score=Sound(int(folder.name[:2])*211);runpy.run_path(str(folder/'score.py'))['compose'](score);score.save(output)

