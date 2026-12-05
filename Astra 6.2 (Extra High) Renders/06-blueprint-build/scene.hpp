namespace drawing {
void pen(Scene&s,vector<V> path,float width, unsigned color,float t,float from,float to){float f=step(t,from,to);stroke(s,path,width,{color,4},f);
 if(f>.01&&f<.98){float len=0;for(int k=1;k<path.size();k++)len+=length(path[k]-path[k-1]);float rem=f*len;for(int k=1;k<path.size();k++){float seg=length(path[k]-path[k-1]);if(rem>seg){rem-=seg;continue;}V p=lerp(path[k-1],path[k],rem/seg);s.ball(p,V{.06f,.06f,.06f},{0xffc368,4,.55},8,6);break;}}}
void loop(Scene&s,V p,float r,float t,float begin){vector<V> a;for(int j=0;j<=36;j++){float q=TAU*j/36;a.push_back(p+V{r*cosf(q),r*sinf(q),0});}pen(s,a,.021,0xffcd76,t,begin,begin+.53f);}
}
void scene06(Scene&s,float t){using namespace drawing;
 float tilt=step(t,4.5,8.0),lift=step(t,8.0,11.85)-.26f*step(t,13.0,14.7);
 s.eye=V{.03f+4.55f*tilt,1.1f+3.05f*tilt,14};s.target=V{0,.75f,0};s.height=7.20;s.ambient=.72;s.sun=V{-6,8,4};s.bgTop=rgb(0x123659);s.bgBottom=rgb(0x21557b);
 // The cyanotype sheet stays square to the reader while the physical drawing rotates.
 M view=look(s.eye,s.target);M paper=simd_inverse(view);s.push(paper);for(int i=-19;i<=19;i++){unsigned c=i%5?0x20496b:0x305778;s.rod(V{i*.42f,-4,-23},V{i*.42f,4,-23},i%5?.003f:.006f,{c,4},4);}
 for(int i=-10;i<=10;i++){s.rod(V{-8,i*.42f,-23},V{8,i*.42f,-23},.004,{i%5?0x20496bu:0x305778u,4},4);}s.pop();
 unsigned ink=0xe3efe6,ghost=0x75abbb,hot=0xffca71;
 for(int a:{-1,1}){float xx=3.5f*a;
 for(float z:{-.64f,.64f}){pen(s,{V{a*5.65f,-.03f,z},V{xx,-.03f,z},V{xx,-1.39f,z},V{a*5.65f,-1.39f,z},V{a*5.65f,-.03f,z}},.025,ink,t,.2,.2+1.4);
 for(int j=0;j<8;j++){float x=a*(3.72f+j*.25f);pen(s,{V{x,-.17f,z},V{x+.20f,-.49f,z}},.010,ghost,t,.75,1.7);}
 pen(s,{V{xx+a*.50f,-.04f,z},V{xx+a*.50f,.93f,z},V{xx,.93f,z},V{xx,.08f,z}},.031,ink,t,.95,2.55);loop(s,V{xx,.13f,z},.125,t,2.20);}
 s.at(V{xx,.13f,0},[&]{s.turn(-a*lift*.77f,V{0,0,1},[&]{
 float dir=-a;for(float z:{-.54f,.54f}){pen(s,{V{-dir*.64f,.04f,z},V{dir*3.48f,.04f,z},V{dir*3.48f,.19f,z},V{dir*1.51f,.76f,z},V{0,1.02f,z},V{-dir*.64f,.67f,z},V{-dir*.64f,.04f,z}},.038,ink,t,1.8,3.85);
 for(int j=0;j<5;j++){float x=j*.64f,h=1.01f-x*.22f;pen(s,{V{dir*x,.08f,z},V{dir*(x+.32f),h,z},V{dir*(x+.64f),.08f,z}},.019,ghost,t,2.6f+j*.12f,3.9f+j*.12f);}}
 for(int j=0;j<=8;j++){float x=dir*j*.41f;pen(s,{V{x,.09f,-.54f},V{x,.09f,.54f}},.024,ink,t,2.6f+j*.095f,4.2f+j*.095f);}
 });});}
 // Dashed center, abutment dimensions, arrowheads and angle gauge.
 for(int i=0;i<30;i++){float x=-5.5f+i*.37f;pen(s,{V{x,-.78f,.71f},V{x+.23f,-.78f,.71f}},.011,ghost,t,.15,.95);}
 for(float x:{-3.5f,3.5f}){pen(s,{V{x,-1.52f,.73f},V{x,-1.91f,.73f}},.014,ink,t,4.1,4.9);}
 pen(s,{V{-3.5f,-1.74f,.73f},V{3.5f,-1.74f,.73f}},.011,ink,t,4.18,5.08);
 for(float a:{-1.f,1.f})pen(s,{V{a*3.25f,-1.66f,.73f},V{a*3.50f,-1.74f,.73f},V{a*3.25f,-1.82f,.73f}},.015,ink,t,4.7,5.2);
 if(t>5)s.text("CLEAR SPAN",V{0,-2.04f,.75f},.21,2,{ink},.5);if(t>8){vector<V> arc;for(int j=0;j<=30;j++){float a=.78f*j/30;arc.push_back(V{-3.5f+1.50f*cosf(a),.13f+1.50f*sinf(a),.66f});}pen(s,arc,.017,hot,t,8,11.3);}
 s.flat("BASCULE",90,145,101,3,0xe7eee5);s.flat("A bridge in balance",96,200,39,1,0xb3d0d0);
 s.flat(t<4.5?"FRONT ELEVATION":t<8?"AXONOMETRIC PROJECTION":"ROTATION ABOUT TRUNNION",1816,1030,27,2,0xffcb78,1);
}
