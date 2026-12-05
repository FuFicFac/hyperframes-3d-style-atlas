namespace bath{
using Wire=vector<V2>;
vector<Wire> tubing(char c){switch(c){
 case 'N':return {{{0,0},{0,1},{.63f,0},{.63f,1}}};
 case 'I':return {{{.05f,1},{.55f,1}},{{.30f,1},{.30f,0}},{{.05f,0},{.55f,0}}};
 case 'G':return {{{.64f,.82f},{.55f,.97f},{.22f,1},{.05f,.89f},{0,.69f},{0,.23f},{.12f,.04f},{.43f,0},{.62f,.11f},{.62f,.45f},{.38f,.45f}}};
 case 'H':return {{{0,0},{0,1}},{{.65f,0},{.65f,1}},{{.02f,.48f},{.63f,.48f}}};
 case 'T':return {{{-.02f,1},{.68f,1}},{{.33f,.96f},{.33f,0}}};
 case 'S':return {{{.66f,.87f},{.51f,1},{.18f,.98f},{.04f,.82f},{.04f,.64f},{.17f,.51f},{.48f,.46f},{.63f,.33f},{.63f,.16f},{.49f,.02f},{.19f,0},{.02f,.13f}}};
 case 'W':return {{{0,1},{.10f,0},{.35f,.52f},{.59f,0},{.70f,1}}};
 case 'M':return {{{0,0},{0,1},{.34f,.48f},{.68f,1},{.68f,0}}};}return {};}
float strike(float t,float at,int seed){float x=t-at;if(x<0)return 0;if(x<.56f)return hash1(int(x*19)+seed)>.41f?.90f:.018f;return .93f+.035f*sinf(t*28+seed);}
void tube(Scene&s,Wire w,float x,float y,float size,float z,unsigned c,float power,float radius=.044f){
 vector<V> path;for(auto a:w)path.push_back(V{x+size*a.x,y+size*a.y,z});Surface lamp{blend(0x544857,c,.26f+.67f*power),1,1.95f*power};
 for(int i=1;i<path.size();i++)s.rod(path[i-1],path[i],radius,lamp,8);
 for(int i=0;i<path.size();i++)s.ball(path[i],V{radius,radius,radius},lamp,6,4);
 for(int k:{0,int(path.size())-1}){auto p=path[k];s.rod(p-V{0,0,.12f},p,.064,{0x342e39,2},8);}
}
}
void scene03(Scene&s,float t){using namespace bath;
 s.target=V{0,0,0};s.eye=V{1.7f-1.75f*step(t,0,12),.56f,13};s.height=6.65f-.35f*step(t,0,10);s.ambient=.43f;s.sun=V{-5,6,6};s.fill=V{.70f,.67f,.95f};s.bgTop=rgb(0x171424);s.bgBottom=rgb(0x211c32);
 for(int j=-6;j<7;j++)for(int i=-9;i<10;i++){float x=i*1.11f+(j%2)*.555f,y=j*.42f;float spill=expf(-.07f*(x+2)*(x+2)-.48f*y*y)*strike(t,.65,4);
 unsigned col=blend(blend(0x292c3b,0x464151,hash1(i*60+j)),0x88576c,spill*.55f);s.box(V{x,y,-.39f+.007f*hash1(i+j)},V{1.08f,.394f,.23f},{col});}
 auto bracket=[&](float x,float y){s.discXY(V{x,y,-.04f},.095,.26,{0x625a61,2},16);s.discXY(V{x,y,.10f},.042,.02,{0xb3a394,2},12);};
 s.box(V{0,0,-.13f},V{10.85f,4.81f,.18f},{0x132b37,2});s.box(V{0,0,-.014f},V{10.68f,4.65f,.07f},{0x1a2635});
 for(float x:{-5.17f,5.17f})for(float y:{-2.19f,2.19f})bracket(x,y);
 for(int row=0;row<2;row++){string word=row?"SWIM":"NIGHT";float scale=row?1.45f:1.03f,x0=-4.44f,y=row?-1.39f:.43f;
 for(int i=0;i<word.size();i++)for(auto w:tubing(word[i]))tube(s,w,x0+i*(row?1.23f:1.02f),y,scale,.15f,row?0xff7189:0xffbb70,strike(t,(row?3.75f:.65f)+i*.16f,i*7+row),row?.053:.043);}
 float on=strike(t,6.48,15),dive=step(t,7.3,9.2);
 Wire ring;for(int i=0;i<=76;i++){float a=TAU*i/76;ring.push_back({1.69f*cosf(a),1.69f*sinf(a)});}tube(s,ring,2.94f,.19f,1,.12f,0x579cb5,.26f+.55f*on,.021);
 float cy=.49f-.46f*dive;Wire head;for(int i=0;i<=24;i++){float a=TAU*i/24;head.push_back({.16f*cosf(a),.16f*sinf(a)});}tube(s,head,3.53f,cy+.21f,1,.21f,0xffca82,on);
 tube(s,{{-.96f,.38f},{-.49f,.62f},{-.09f,.45f},{.29f,.30f},{.54f,.05f},{.87f,-.06f},{1.12f,-.26f}},2.92f,cy,1,.21f,0xffa978,on);
 tube(s,{{-.88f,.04f},{-.37f,.26f},{-.03f,.15f},{.27f,-.02f}},2.92f,cy,1,.21f,0xffa978,on);
 for(int k=0;k<3;k++){Wire wave;for(int i=0;i<=38;i++){float x=-1.14f+2.28f*i/38;wave.push_back({x,.09f*cosf(x*7.6f+k*.6f)});}tube(s,wave,2.95f,-.32f-.24f*k,1,.18f,0x55e8e0,strike(t,8.8f+k*.32f,k+66),.032);}
 s.text("MUNICIPAL BATHS",V{-4.46f,1.87f,.11f},.24,3,{0xa9c4bc});s.text("OPEN  AFTER  DUSK",V{4.51f,-2.03f,.11f},.21,2,{0xe6ad91},1);
}
