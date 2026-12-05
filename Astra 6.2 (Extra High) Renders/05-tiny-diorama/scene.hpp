namespace route {
void tile(Scene&s,float w,float d,float y,float thick,float rad,unsigned col){
 vector<V2> loop;for(int k=0;k<4;k++){float a=PI/2*k;float x=(k==0||k==3?1:-1)*(w/2-rad),z=(k<2?1:-1)*(d/2-rad);for(int j=0;j<=8;j++){float q=a+j*(PI/2)/8;loop.push_back({x+rad*cosf(q),z+rad*sinf(q)});}}
 for(int k=0;k<loop.size();k++){auto a=loop[k],b=loop[(k+1)%loop.size()];V A={a.x,y,a.y},B={b.x,y,b.y},D={0,-thick,0};s.tri(V{0,y,0},B,A,{col});s.quad(A,B,B+D,A+D,{col});}}
void house(Scene&s,V p,float scale,unsigned wall,unsigned roof){s.at(p,[&]{s.size(V{scale,scale,scale},[&]{
 s.box(V{0,.57f,0},V{1.37f,1.15f,1.05f},{wall});for(float z:{-.56f,.56f})s.tri(V{-.78f,1.12f,z},V{.78f,1.12f,z},V{0,1.79f,z},{wall});
 for(int side:{-1,1}){s.quad(V{side*.85f,1.09f,-.64f},V{side*.85f,1.09f,.64f},V{0,1.84f,.64f},V{0,1.84f,-.64f},{roof});}s.box(V{.39f,1.52f,-.16f},V{.2f,.67f,.25f},{0xad7366});
 s.box(V{.25f,.33f,.54f},V{.32f,.66f,.055f},{0x497572});for(float x:{-.38f,.4f}){s.box(V{x,.79f,.548f},V{.28f,.29f,.05f},{0xffe0a1});s.box(V{x,.79f,.582f},V{.029f,.30f,.018f},{0xf9edc0});}s.box(V{.25f,.06f,.71f},V{.55f,.14f,.30f},{0xe3cab1});});});}
void bottle(Scene&s,V p,float h){s.at(p,[&]{s.lathe(V{0,0,0},{{0,0},{.22f*h,0},{.23f*h,.62f*h},{.13f*h,.80f*h},{.13f*h,h},{0,h}},12,{0xf8ebc9});s.cyl(V{0,h,0},.15f*h,.10f*h,{0xeb785c},12);});}
}
void scene05(Scene&s,float t){using namespace route;
 float f=step(t,.12f,1.7f),settle=1.0f+.11f*expf(-3*std::max(0.f,t-.76f))*sinf(8*std::max(0.f,t-.76f));
 s.bgTop=rgb(0xb9d7cb);s.bgBottom=rgb(0xf2e7cd);s.sun=V{-5,8,4};s.ambient=.77;s.height=8.4f-.57f*step(t,2,13);s.target=V{0,.65f,0};s.eye=V{6.2f-3.2f*step(t,0,15),7.1f,12.6f};s.fill=V{.82f,.88f,.88f};
 s.box(V{0,-1.5f,0},V{75,.2f,65},{0xc2d7bd});
 s.at(V{0,(1-f)*.69f+.025f*sinf(t*1.4f),0},[&]{s.size(V{1,settle,1},[&]{
 tile(s,9.9,6.05,-.54,.29,.52,0x817767);tile(s,10.10,6.22,-.31,.27,.56,0xb88767);tile(s,10.24,6.36,-.10,.25,.59,0xcaa274);tile(s,10.35,6.48,.065,.20,.62,0x98b582);
 for(int i=0;i<23;i++){float x=-4.8f+.43f*i;if(i%4!=1)s.ball(V{x,-.31f-.095f*hash1(i),3.104f},V{.07f+.06f*hash1(i+3),.059f,.045f},{0x8c806d},7,4);}
 s.box(V{0,.082f,1.08f},V{10.22f,.055f,1.4f},{0x677d7b});for(int i=0;i<20;i++)s.box(V{-4.8f+.5f*i,.115f,1.09f},V{.27f,.02f,.048f},{0xf5e7bd});
 for(int i=0;i<3;i++){float x=-.48f+1.89f*i;float g=.32f+.68f*step(t,.2f+i*.27f,1.2f+i*.27f);s.at(V{x,.07f,-.79f+.19f*i},[&]{s.size(V{1,g,1},[&]{house(s,V{0,0,0},1.03f,i==1?0xe9ae79:0xf4d49c,i==1?0x548b86:0xba6557);});});}
 // Picket rails, paved walks and planted window boxes define the scale.
 for(int j=0;j<3;j++){float xx=-.48f+1.89f*j,zz=-.79f+.19f*j;for(int k=0;k<3;k++)s.box(V{xx+.25f,.104f,zz+.64f+k*.14f},V{.47f,.035f,.12f},{0xd7c3a1});
 s.box(V{xx-.39f,.69f,zz+.58f},V{.38f,.10f,.14f},{0xb87654});for(int k=0;k<4;k++)s.ball(V{xx-.53f+k*.085f,.77f,zz+.59f},V{.052f,.060f,.052f},{k%2?0xd87872u:0xf0b46bu},7,4);
 }
 for(int k=0;k<10;k++){float x=-4.45f+.15f*k;s.box(V{x,.21f,2.24f},V{.075f,.31f,.06f},{0xeed8aa});s.rod(V{x,.36f,2.24f},V{x,.43f,2.24f},.052,{0xeed8aa},4,.0);}
 s.box(V{-3.77f,.23f,2.22f},V{1.46f,.043f,.07f},{0xe7d1a6});
 // Creamery's cylindrical milk tank, service booth, pipes and painted sign.
 s.box(V{-3.1f,.66f,-.56f},V{2.0f,1.22f,1.47f},{0xe8c7a0});s.box(V{-3.1f,1.31f,-.56f},V{2.17f,.18f,1.61f},{0x588d89});s.box(V{-3.1f,.65f,.197f},V{1.46f,.50f,.06f},{0x386f72});s.text("DAIRY",V{-3.10f,.56f,.24f},.35,3,{0xffe4b3},.5);
 s.lathe(V{-3.88f,.08f,-1.67f},{{.45,0},{.45,1.63},{.38,1.83},{.18,1.93},{0,1.95}},24,{0xb7d0c5,2});s.ring(V{-3.88f,1.30f,-1.67f},.462,.44,.05,{0x6e9690,2},24);
 for(int i=0;i<17;i++){float xx=-4.56f+9.0f*hash1(i+166),zz=i<12?-2.58f:2.43f;if(i>=12)continue;float h=.75f+.81f*hash1(i*3);s.rod(V{xx,.09f,zz},V{xx,h,zz},.065,{0x8e7759});s.ball(V{xx,h+.12f,zz},V{.34f,.47f+.11f*hash1(i),.33f},{i%2?0x618f79u:0x7eaa7du,3},14,9);}
 float run=step(t,2.5,8.4)*.72f+step(t,10.7,14.4)*.28f,xx=-3.86f+7.9f*run;
 s.at(V{xx,.12f,1.38f},[&]{s.box(V{-.21f,.52f,0},V{1.12f,.77f,.72f},{0xf6deaa});s.box(V{.51f,.37f,0},V{.6f,.47f,.70f},{0x5f9c96});s.box(V{.42f,.72f,0},V{.40f,.34f,.67f},{0x54838a});s.box(V{.42f,.91f,0},V{.49f,.08f,.76f},{0xf3dfb5});for(float x:{-.46f,.51f})for(float z:{-.36f,.36f}){s.discXY(V{x,.23f,z},.209,.11,{0x354644},16);s.discXY(V{x,.23f,z*1.15f},.099,.025,{0xdce1b7},16);}s.text("MILK",V{-.24f,.47f,.369f},.27,3,{0x3c7773},.5);});
 float crateZ=2.05f;for(int side:{-1,1}){s.box(V{1.48f+side*.51f,.21f,crateZ},V{.06f,.32f,.50f},{0xb98151});s.box(V{1.48f,.195f,crateZ+side*.24f},V{1.02f,.19f,.052f},{0xc1945e});}
 for(int i=0;i<3;i++){float h=step(t,8.1f+i*.28f,8.7f+i*.28f);if(h>0)bottle(s,V{1.15f+i*.32f,.15f+(1-h)*.60f,crateZ},.55f*h);}
 });});
 s.flat("The milk run",89,139,86,1,0x294c49);s.flat(t<3?"Before the town wakes.":t<9?"First stop, Juniper Lane.":"Three bottles in the crate.",95,193,30,0,0x325950);
}
