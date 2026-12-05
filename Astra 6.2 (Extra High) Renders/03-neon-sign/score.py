def compose(s):
    s.tone(.12,34.51,14.80,.050,'pad')
    for row,at in enumerate([.65,3.75]):
        for j in range(5-row):
            s.fx(at+j*.16,'electric',.46,.32,1,-.46+.10*j)
            s.fx(at+j*.16+.08,'clack',.035,.12,1.45,-.4+.08*j)
    for i,t in enumerate([6.48,8.8,9.12,9.44]):s.fx(t,'electric',.44,.27,1,.58);s.tone(t+.12,65+i*2,.59,.10,'bell',.54)
    for i,t in enumerate([3.92,5.45,6.98,8.51,10.04,11.57,13.1]):
        s.tone(t,[41,48,44,46,41,48,46][i],1.40,.18,'felt',-.18);s.fx(t,'thump',.16,.19,.84)
    s.fx(9.61,'air',1.4,.22,1,.58)
