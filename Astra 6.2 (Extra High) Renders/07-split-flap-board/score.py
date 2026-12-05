def compose(s):
    belt=' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-'
    rows=[['2340','OSTEND  ','OPEN '],['2355','ANTWERP ','WAIT '],['0010','CALAIS  ','WAIT ']]
    updated=['GONE ','BOARD','OPEN ']; bins={}
    def flips(t,a,b,speed,pan):
        for j in range((belt.index(b)-belt.index(a))%len(belt)):
            k=round((t+j/speed)*42);bins.setdefault(k,[]).append(pan)
    for row,groups in enumerate(rows):
        for g,chars in enumerate(groups):
            for i,c in enumerate(chars):
                pan=[-.56,-.16,.36][g]+i*.041
                flips(.55+row*.66+g*.13+i*.059,' ',c,15.1+.24*((i+row)%4),pan)
                if g==2:flips(8.1+row*.68+i*.082,c,updated[row][i],14.6,pan)
    for k,places in sorted(bins.items()):s.fx(k/42,'clack',.052,min(.32,.062*len(places)**.5),.65+(k%11)*.057,sum(places)/len(places))
    s.tone(.02,31,14.9,.052,'pad',-.2);s.fx(.14,'air',14.45,.12)
    s.tone(6.46,74,1.2,.085,'bell',.44);s.tone(6.96,69,1.8,.10,'bell',.44)
    for t in [9.1,9.7,10.3]:s.fx(t,'clack',.10,.25,.64,.64)
