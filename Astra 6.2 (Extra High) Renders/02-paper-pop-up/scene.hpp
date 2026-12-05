namespace folio{
void oval(Scene&s,float x,float y,float w,float h,float z,unsigned c){vector<V2> pts;for(int i=0;i<44;i++){float a=TAU*i/44;pts.push_back({x+w*cosf(a),y+h*sinf(a)});}s.card(pts,z,.025,{c},{0xf0dbb0});}
void sheet(Scene&s,float turn){for(int i=0;i<26;i++){float a=float(i)/26,b=float(i+1)/26;
 auto vertex=[&](float u,float z){float angle=PI*turn+.29f*sinf(PI*turn)*u;return V{u*4.8f*cosf(angle),.095f+u*4.8f*sinf(angle)+.18f*sinf(PI*u)*sinf(PI*turn),z};};s.quad(vertex(a,-2.8),vertex(a,2.8),vertex(b,2.8),vertex(b,-2.8),{0xffeab6});}}
}
void scene02(Scene&s,float t){using namespace folio;
 s.eye=V{.9f+.6f*sinf(t*.24f),8.6f,12};s.target=V{0,.68f,0};s.height=6.87;s.sun=V{-5,8,3};s.ambient=.73;s.fill=V{.85f,.81f,.66f};
 s.box(V{0,-.74f,0},V{80,.7f,80},{0x956344});
 for(int i=-11;i<=11;i++){float z=i*1.38f;s.box(V{0,-.375f,z},V{38,.015f,.025f},{0x694431});for(int k=0;k<4;k++){float xx=hash1(i*91+k)*20-10;s.rod(V{xx,-.369f,z+.11f*k+.15f},V{xx+.8f+hash1(22*i+k)*2,-.369f,z+.11f*k+.13f},.007,{0xa97850},4);}}
 for(int side:{-1,1}){s.box(V{side*2.52f,-.21f,0},V{5.06f,.22f,5.94f},{0x174e52});for(int k=0;k<7;k++)s.box(V{side*2.46f,-.104f+k*.027f,0},V{4.91f,.023f,5.72f-k*.011f},{k%2?0xebd4a7u:0xf9e8c2u});}
 float leaf=step(t,6.4,8.4);if(leaf>.001&&leaf<.999)sheet(s,leaf);
 int spread=t<7.45?0:1;float clock=spread?t-7.65f:t;
 float fold=spread?1:1-step(t,5.9,6.65);
 auto hinge=[&](float x,float z,float delay,auto draw){float f=step(clock,delay,delay+1.04)*fold;float wob=clock>delay?expf(-3.3f*std::max(0.f,clock-delay-.65f))*sinf(std::max(0.f,clock-delay-.65f)*9)*.10f:0;s.at(V{x,.10f,z},[&]{s.turn(-(1-f)*PI/2+wob*fold,V{1,0,0},draw);});};
 hinge(2.16,-1.6,.15,[&]{oval(s,0,1.47,1.22,1.22,0,spread?0xe6ac53:0xec7657);for(int k=0;k<13;k++){float a=TAU*k/13;s.rod(V{1.31f*cosf(a),1.47f+1.31f*sinf(a),0},V{1.5f*cosf(a),1.47f+1.5f*sinf(a),0},.012,{0xa66c48},5);}});
 for(int row=0;row<3;row++)hinge(0,-1.14f+row*.62f,.30f+.21f*row,[&]{
  unsigned col[]={0x648d85,0x256a72,0x174951};float hei=(spread?.97f:.73f)-row*.18f;for(int j=0;j<28;j++){float x=-4.14f+j*.30f;
  auto wave=[&](float X){return hei+.16f*sinf(X*2.75f+.7f*row)+.055f*sinf(X*5.5f);};float h1=wave(x),h2=wave(x+.307f);s.card({{x,0},{x+.307f,0},{x+.307f,h2},{x,h1}},0,.036,{col[row]},{0xf4ddb0});if(j%3==0)s.rod(V{x+.03f,h1-.14f,.043f},V{x+.24f,h2-.14f,.043f},.012,{0xb5d5b5},5);}});
 if(!spread)hinge(-1.22,-.78,1.0,[&]{s.card({{-1.3f,.58f},{1.02f,.58f},{.69f,.16f},{-.80f,.16f}},.12,.045,{0xb85a3b},{0xfad9a5});s.rod(V{-.17f,.55f,.18f},V{-.17f,2.8f,.18f},.037,{0x493d34});s.card({{-.24f,.78f},{-1.20f,.84f},{-.24f,2.63f}},.19,.035,{0xf3c76b},{0xffedae});s.card({{-.07f,.8f},{1.02f,.82f},{-.07f,2.37f}},.19,.035,{0xffe8bb},{0xe6c996});for(int i=0;i<3;i++)s.discXY(V{-.57f+.34f*i,.40f,.19f},.047,.02,{0xf6cd81});});
 else hinge(-.72,-.2,.62,[&]{s.at(V{0,.18f+.17f*sinf(clock*1.13f),.43f},[&]{s.card({{-1.44f,1.02f},{-1.72f,1.47f},{-1.46f,1.56f},{-1.15f,1.44f},{-.80f,1.69f},{-.28f,1.86f},{.35f,1.92f},{.91f,1.85f},{1.36f,1.65f},{1.62f,1.40f},{1.69f,1.15f},{1.58f,.94f},{1.20f,.73f},{.72f,.55f},{.03f,.51f},{-.53f,.57f},{-.99f,.73f}},0,.042,{0x246c76},{0xf9e5b9});
 s.card({{-.79f,.86f},{-.28f,.83f},{.30f,.94f},{.88f,1.04f},{1.37f,1.10f},{1.68f,1.17f},{1.58f,.94f},{1.17f,.72f},{.63f,.57f},{.04f,.53f},{-.51f,.60f}},.053f,.022f,{0xadc7b4},{0xf9e5b9});
 s.card({{-1.39f,1.05f},{-2.24f,1.95f},{-1.66f,1.87f},{-1.57f,2.23f},{-1.18f,1.49f}},.02,.036,{0x246971},{0xf9e8ba});oval(s,1.08,1.37,.082,.082,.085,0x213d41);oval(s,1.103,1.397,.019,.019,.115,0xffefc4);
 s.card({{-.27f,1.15f},{.13f,1.03f},{.28f,.74f},{.24f,.48f},{.12f,.26f},{-.06f,.52f},{-.23f,.71f},{-.42f,.95f}},.103,.032,{0x4c8b90},{0xeed9a8});for(int i=0;i<6;i++)s.rod(V{-.4f+i*.25f,.61f,.09f},V{-.32f+i*.25f,.84f,.09f},.012,{0x678f88},4);
 for(int i=-2;i<=2;i++)s.rod(V{.30f,1.90f,.055f},V{.30f+i*.14f,2.46f-.07f*abs(i),.055f},.024,{0x438f96},6);});});
 for(int side:{-1,1}){float x=side*4.54f;
 s.rod(V{x,.099f,1.08f},V{x,.099f,2.49f},.012,{0xb68b63},5);
 s.rod(V{x,.099f,2.49f},V{x-side*.93f,.099f,2.49f},.012,{0xb68b63},5);
 for(int k=0;k<3;k++){s.discXY(V{side*(4.48f-.10f*k),.111f,2.38f},.020f,.009f,{0xac7959},8);}}
 // Printed colophon lives flat on the front margin of the pages.
 s.at(V{-4.04f,.097f,1.58f},[&]{s.turn(-PI/2,V{1,0,0},[&]{s.text("The Tide Almanac",V{0,0,0},.52,1,{0x254c50});s.text(spread?"II.  The water carries a whale.":"I.  The wind carries a sail.",V{0,-.48f,.007f},.265,4,{0x4f5549});});});
 s.at(V{4.04f,.098f,1.8f},[&]{s.turn(-PI/2,V{1,0,0},[&]{s.text(spread?"II":"I",V{0,0,0},.44,4,{0xa35b43},1);});});
}
