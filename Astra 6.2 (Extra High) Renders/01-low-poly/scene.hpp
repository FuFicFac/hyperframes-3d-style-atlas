namespace coast {
float ridge(float x,float z){return .62f+.33f*sinf(x*.61f)+.25f*cosf(z*.92f+x*.24f)-.094f*z*z;}
void pine(Scene&s,float x,float z,float h,int i){float y=ridge(x,z);s.rod(V{x,y-.3f,z},V{x,y+h*.54f,z},h*.07,{0x603e30},6);
 for(int k=0;k<3;k++){float base=y+h*(.12+.22*k);s.rod(V{x,base,z},V{x+.04f,base+h*(.56f-.05f*k),z},h*(.31f-.055f*k),{blend(0x214c44,0x6b936b,.25f*k+.16f*hash1(i))},7,0);}}
void fox(Scene&s,float hop){auto orange=Surface{0xdd5430};s.ball(V{0,.36f,0},V{.48f,.28f,.22f},orange,7,4,true);
 s.ball(V{.38f,.62f,.01f},V{.29f,.27f,.24f},orange,6,4,true);s.rod(V{.42f,.58f,.05f},V{.78f,.52f,.04f},.15,{0xffda9b},5,.025);
 for(int j:{-1,1}){s.rod(V{.34f,.78f,j*.13f},V{.28f,.99f,j*.14f},.10,orange,4,0);s.ball(V{.52f,.67f,j*.19f},V{.045f,.046f,.025f},{0x28272c},6,4,true);
 for(float x:{-.27f,.22f})s.rod(V{x,.3f,j*.12f},V{x+.13f*hop,.04f,j*.15f},.075,{0x5b3a35},5,.045);}
 s.rod(V{-.28f,.3f,0},V{-.78f,.52f,0},.12,orange,6,.16);s.rod(V{-.78f,.52f,0},V{-1.02f,.67f,0},.16,{0xffe4bd},6,.01);}
}
void scene01(Scene&s,float t){using namespace coast;
 float journey=step(t,2.1,11.4),x=mixf(-4.65f,4.5f,journey),z=.65f+.5f*sinf(x*.69f);
 s.target=V{.12f+.60f*journey,1.24f,0};s.eye=s.target+V{2.3f-2.7f*journey,4.0f,13};s.height=7.6f-.55f*sinf(PI*journey);s.bgTop=rgb(0xe6af91);s.bgBottom=rgb(0xffe3ad);s.sun=V{-6,8,-1};s.fill=V{.80f,.83f,1};s.ambient=.76;
 // Distant headlands and the sun are set behind a moving strip of sea.
 s.ball(V{4.0f,.10f,-10},V{.88f,.88f,.28f},{0xffdaa3,4,.08},36,18);
 for(int i=0;i<20;i++){float xx=-23+2.4*i;float h=1.05f+2.03f*hash1(i+97);s.rod(V{xx,-2.9f,-10+hash1(i)*1.6f},V{xx+.6f,h-2.7f,-10},2.6,{blend(0x9c8795,0xc4a499,hash1(i+11))},5,0);}
 auto water=[&](int i,int j){float xx=i*1.24f,zz=j*1.22f;return V{xx,-1.34f+.085f*sinf(t*.85f+xx*.8f+zz),zz};};
 for(int i=-16;i<16;i++)for(int j=-12;j<10;j++){auto a=water(i,j),b=water(i+1,j),c=water(i+1,j+1),d=water(i,j+1);s.tri(a,c,b,{blend(0x4a91a4,0x8dbcb8,hash1(i*33+j))});s.tri(a,d,c,{blend(0x4e91a0,0x9dc1b9,hash1(i*32+j+23))});}
 auto land=[&](int i,int j){float xx=i*.70f+.18f*(hash1(i*91+j)-.5f),zz=j*.76f+.15f*sinf(i+j);return V{xx,ridge(xx,zz)-std::max(0.f,fabsf(xx)-5.4f)*1.65f,zz};};
 for(int i=-10;i<10;i++)for(int j=-5;j<5;j++){V a=land(i,j),b=land(i+1,j),c=land(i+1,j+1),d=land(i,j+1);
 auto shade=[&](V a,V b,V c,int k){float yy=(a.y+b.y+c.y)/3;unsigned lo=yy<-.6?0xa67b5f:yy<-.12?0xc09a6d:0x769456,hi=yy<-.6?0x626675:yy<-.12?0xf1c08b:0xaeaf67;s.tri(a,b,c,{blend(lo,hi,hash1(k))});};shade(a,c,b,i*198+j);shade(a,d,c,i*198+j+9);}
 for(int i=0;i<62;i++){float xx=-6+12*hash1(93+i),zz=-3.25+6*hash1(i+180);if((zz>1.15f&&xx>-4.9f&&xx<5.0f)||fabsf(zz-(.65f+.5f*sinf(xx*.69f)))<.78f||hypotf(xx-4.6f,zz+.45f)<1.08f)continue;pine(s,xx,zz,.56f+1.18f*hash1(i+36),i);}
 for(int i=0;i<24;i++){float xx=-4.65f+9.15f*i/23,zz=.65f+.5f*sinf(xx*.69f);s.ball(V{xx,ridge(xx,zz)+.024f,zz},V{.24f,.032f,.14f},{0xe2c18a},6,3,true);}
 for(int i=0;i<4;i++){float xx=-4.2f+i*2.1f,zz=.22f+.5f*sinf(xx*.69f),yy=ridge(xx,zz);float f=step(t,1.3f+i*2.1,1.8f+i*2.1);s.rod(V{xx,yy,zz},V{xx,yy+.66f*f,zz},.021,{0x684139});if(f>.01)s.tri(V{xx,yy+.6f*f,zz},V{xx+.30f,yy+.49f*f,zz+.04f*sinf(t*3+i)},V{xx,yy+.39f*f,zz},{0xed6943});}
 float ly=ridge(4.6,-.45);s.at(V{4.6f,ly,-.45f},[&]{s.lathe(V{0,0,0},{{.53,0},{.48,.23},{.34,1.85},{.42,1.88},{.42,2.02}},10,{0xf1dcb5},false);s.lathe(V{0,0,0},{{.45,.66},{.40,1.22}},10,{0xbe563e},false);s.cyl(V{0,2.22f,0},.27,.41,{0xffcb75,1,step(t,10.8,12)*2},10);s.rod(V{0,2.43f,0},V{0,2.85f,0},.51,{0x3d5459},10,.01);for(int k=0;k<6;k++){float a=TAU*k/6;s.rod(V{.32f*cosf(a),1.96f,.32f*sinf(a)},V{.32f*cosf(a),2.43f,.32f*sinf(a)},.032,{0x35444c});}});
 if(t>11.20f){float on=step(t,11.20f,11.95f);float wave=fmodf(t-11.20f,1.8f)/1.8f;
 for(int i=0;i<8;i++){float a=i*TAU/8+t*.10f;V base={4.6f,ly+2.22f,-.45f};V dir={cosf(a),.03f*sinf(a),sinf(a)};s.rod(base+dir*.45f,base+dir*(.49f+on*(.32f+.16f*wave)),.020f,{0xffd486,4,.48f},6,.008f);}}
 float h=fabsf(sinf(journey*PI*9));s.at(V{x,ridge(x,z)+.05f+.36f*h,z},[&]{s.turn(.10f*cosf(journey*PI*9),V{0,0,1},[&]{fox(s,h);});});
 s.flat("Last light",92,154,102,1,0x382d32);s.flat(t<6?"A fox takes the ridge.":t<11?"Nine bounds to the headland.":"The lantern wakes.",98,216,32,0,0x493a38);
}
