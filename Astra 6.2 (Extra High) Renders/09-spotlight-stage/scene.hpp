namespace theatre{
void plate(Scene&s,vector<V2> outline,float z,unsigned tone){s.card(outline,z,.044,{tone},{0x956f45});vector<V> edge;for(auto q:outline)edge.push_back(V{q.x,q.y,z+.046f});edge.push_back(edge.front());s.path(edge,.018,{0x483c42},6);}
void veil(Scene&s,V tip,V l,V r){size_t n=s.solid.size();s.tri(tip,l,r,{0xf5cb85,5});s.type.insert(s.type.end(),s.solid.begin()+n,s.solid.end());s.solid.resize(n);}
void fox(Scene&s){plate(s,{{-.72f,.36f},{-1.42f,.75f},{-1.19f,1.03f},{-.78f,.94f},{-.43f,.76f},{.10f,.99f},{.59f,.82f},{.51f,.59f},{.12f,.26f},{-.19f,.16f}},.06,0xc66b43);
 plate(s,{{.23f,.83f},{.28f,1.43f},{.45f,1.29f},{.69f,1.56f},{.75f,1.23f},{1.14f,1.04f},{.76f,.86f},{.55f,.75f}},.13,0xe3a05f);
 plate(s,{{.52f,.91f},{.66f,1.04f},{1.12f,1.04f},{.77f,.86f}},.19,0xf2d5a0);
 plate(s,{{-1.44f,.75f},{-1.21f,1.03f},{-.96f,1.0f},{-1.05f,.78f},{-.96f,.66f}},.14,0xf2d5a0);
 for(float x:{-.48f,.18f})plate(s,{{x-.15f,.47f},{x+.18f,.41f},{x+.08f,.10f},{x+.24f,.055f},{x-.11f,.02f}},.16,0x80513d);
 s.discXY(V{.75f,1.15f,.21f},.038,.03,{0x292b30},12);for(int k=0;k<8;k++)s.rod(V{-.68f+k*.12f,.67f,.114f},V{-.64f+k*.12f,.74f,.114f},.009,{0x915139},5);}
}
void scene09(Scene&s,float t){using namespace theatre;
 s.eye=V{.3f-.3f*step(t,0,6),1.39f,14};s.target=V{0,1.18f,0};s.height=6.76f-.23f*step(t,0,8);s.ambient=.58f;s.sun=V{-4,8,5};s.fill=V{.84f,.67f,.74f};s.bgTop=rgb(0x34202f);s.bgBottom=rgb(0x493041);
 s.box(V{0,1.36f,-1.5f},V{12,6.1f,.10f},{0x273e57});for(int i=0;i<51;i++){float x=-5+10*hash1(i+6),y=.8f+2.95f*hash1(i+83);float r=.016f+.022f*hash1(i*15);s.discXY(V{x,y,-1.41f},r,.02,{0xe6c68c,1,.24},5);}
 for(int layer=0;layer<2;layer++)for(int i=0;i<16;i++){float x=-5.7f+i*.75f,z=-1.21f+.45f*layer,h=.50f+1.50f*hash1(i+44*layer);plate(s,{{x-.65f,-.77f},{x+.71f,-.77f},{x+.38f,.41f},{x+.55f,.42f},{x+.20f,.93f},{x+.31f,.95f},{x,h},{x-.31f,.94f},{x-.2f,.92f},{x-.53f,.40f},{x-.37f,.42f}},z,layer?0x385c63:0x536b78);}
 for(int i=-12;i<=12;i++)s.box(V{i*.44f,-.53f,.15f},V{.421f,.14f,4.08f},{blend(0x8b5f46,0xba8660,hash1(i))});
 float drop=step(t,6.3,10.75),moonX=1.42f+.30f*drop,moonY=2.42f-1.77f*drop;
 s.rod(V{moonX,4.10f,-.53f},V{moonX,moonY,-.53f},.009,{0xbb9e77,2},4);s.discXY(V{moonX,moonY,-.49f},.52,.072,{0xfcd591,1,.28},56);for(int k=0;k<5;k++){float a=.82f*k;s.discXY(V{moonX+.31f*cosf(a),moonY+.31f*sinf(a),-.44f},.039f+.02f*hash1(k),.009,{0xdfb67d},12);}
 s.ball(V{1.53f,-.435f,.40f},V{1.52f,.038f,.66f},{0x698b88,2},36,7);
 for(int k=0;k<3;k++){vector<V> ripple;float r=(.20f+.20f*k)*(1+.13f*sinf(3*t-k));for(int i=0;i<=45;i++){float a=TAU*i/45;ripple.push_back(V{1.56f+r*cosf(a),-.387f,.42f+.48f*r*sinf(a)});}s.path(ripple,.011f,{blend(0x7d9c93,0xf1d597,drop)},5);}
 float walk=step(t,2.7,6.5);s.at(V{-3.0f+2.89f*walk,-.439f+.04f*fabsf(sinf(PI*walk*6)),.44f},[&]{s.turn(.085f*drop,V{0,0,1},[&]{fox(s);});});
 float open=step(t,.42f,3.45f)-.32f*step(t,13.2f,14.95f);
 for(int side:{-1,1}){
 for(int j=0;j<48;j++){auto cloth=[&](int n,int row){float u=n/48.f,v=row/12.f;float inner=4.75f-(4.71f-(3.69f+.53f*sinf(PI*v))*open)*u;float z=.74f+.14f*cosf(u*PI*14+.7f*v)+.04f*sinf(4*v);return V{side*inner,-.49f+v*4.76f+.07f*cosf(u*PI*14)*(1-v),z};};
 for(int k=0;k<12;k++){V A=cloth(j,k),B=cloth(j+1,k),C=cloth(j+1,k+1),D=cloth(j,k+1);s.quad(A,B,C,D,{blend(0x711f39,0xb94855,.5f+.45f*cosf(j*TAU*7/48))});}}
 s.box(V{side*4.88f,1.61f,.86f},V{.59f,5.04f,.62f},{0x593345});for(int k=-2;k<=2;k++)s.rod(V{side*4.88f+k*.076f,-.48f,1.2f},V{side*4.88f+k*.076f,3.86f,1.2f},.037,{0xd5a559,2});
 for(float y:{-.53f,-.34f,3.74f,3.93f})s.box(V{side*4.88f,y,1.08f},V{.78f,.13f,.65f},{0xca9955,2});}
 for(int side:{-1,1}){s.box(V{side*6.38f,1.1f,.68f},V{2.41f,6.8f,.36f},{0x512b3d});for(int k=0;k<4;k++)s.box(V{side*(5.36f+k*.29f),1.15f,.88f},V{.02f,6.55f,.02f},{0x70394e});}
 s.box(V{0,3.99f,.96f},V{10.72f,.39f,.59f},{0x77533d,2});s.box(V{0,3.91f,1.28f},V{10.48f,.082f,.08f},{0xe5b66b,2});
 for(int j=0;j<7;j++){float x=-4.03f+j*1.34f;vector<V> swag;for(int i=0;i<=20;i++){float q=i/20.f;swag.push_back(V{x-.68f+1.36f*q,3.71f-.24f*sinf(PI*q),1.06f});}s.path(swag,.11,{0x9d3246});for(auto p:swag)s.rod(p,p-V{0,.12f,0},.013,{0xe3af62,2},5);}
 s.box(V{0,-.66f,1.80f},V{10.7f,.34f,.28f},{0x684338});for(int j=-13;j<=13;j++)s.ball(V{j*.37f,-.52f,1.84f},V{.057f,.074f,.06f},{0xffc46b,1,1.25f},10,6);
 s.box(V{0,-1.18f,1.7f},V{10.65f,.65f,.20f},{0x48313c});s.text("Borrowed Light",V{0,-1.30f,1.83f},.43,1,{0xf0d49a},.5);
 for(int j=-8;j<=8;j++){float x=j*.79f;float y=-1.77f+.11f*hash1(j);s.ball(V{x,y,2.13f},V{.27f,.29f,.20f},{0x282530},12,8);if(j%3==0){s.cyl(V{x,y+.31f,2.13f},.22f,.25f,{0x292530},16);s.cyl(V{x,y+.21f,2.13f},.30,.045,{0x292530},16);}}
 if(walk>.1)veil(s,V{-2.91f,3.56f,.63f},V{-1.32f,-.37f,.79f},V{.48f,-.37f,.79f});if(drop>.05)veil(s,V{3.85f,3.63f,.41f},V{.82f,-.34f,.53f},V{2.31f,-.34f,.53f});
}
