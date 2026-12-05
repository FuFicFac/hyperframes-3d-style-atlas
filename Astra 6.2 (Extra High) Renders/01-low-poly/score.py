import math
def compose(s):
    for i,n in enumerate([48,55,60,64]):s.tone(.1+i*.32,n,14.5,.040,'pad',-.4+.22*i)
    s.fx(.1,'air',14.6,.09)
    for i in range(1,10):
        # Invert the motion's smoothstep so each footfall reaches its landing frame.
        q=i/9;u=.5-math.sin(math.asin(1-2*q)/3);at=2.1+9.3*u
        s.fx(at,'thump',.14,.22,1.05+i*.06,-.65+i*.14)
        s.tone(at+.03,[60,64,67,69,67,64,69,71,72][i-1],.63,.10,'felt',-.5+i*.1)
    s.phrase([(11.25,76,1.4,.4),(11.6,79,1.45,.2),(12.55,72,1.8,-.15)],'bell',.17)
