namespace optics{
void rim(Scene&s,float r,float inner,float h,unsigned c){s.lathe(V{0,0,0},{{inner,-h/2},{r-.025f,-h/2},{r,-h/2+.023f},{r,h/2-.023f},{r-.025f,h/2},{inner,h/2},{inner,-h/2}},72,{c,2});}
void lens(Scene&s,float r,float h,unsigned c){s.lathe(V{0,0,0},{{0,-h*.65f},{r*.53f,-h*.53f},{r*.91f,-h*.21f},{r,0},{r*.94f,h*.22f},{r*.62f,h*.49f},{r*.28f,h*.64f},{0,h*.66f}},72,{c,2});s.ring(V{0,0,0},r+.035f,r-.01f,.065f,{0x37464a,2},72);
 for(int k=0;k<2;k++){vector<V> arc;float R=r*(.74f-.15f*k);for(int j=0;j<=28;j++){float a=.66f+j*.045f+k*.23f;arc.push_back(V{R*cosf(a),h*(.43f+.13f*k),R*sinf(a)});}s.path(arc,k?.010f:.023f,{k?0x91b9bbu:0xc1d1c2u,2},6);}}
void faceLabel(Scene&s,const string& word,float radius,float y,float center,float size){float span=word.size()*.108f;for(int j=0;j<word.size();j++){float a=center-span*.5f+j*.108f;s.turn(a,V{0,1,0},[&]{s.at(V{0,y,radius},[&]{s.turn(-PI/2,V{1,0,0},[&]{s.text(string(1,word[j]),V{0,0,0},size,2,{0xe3ddc5},.5);});});});}}
void rule(Scene&s,V2 a,V2 b,float width,unsigned color){float dx=b.x-a.x,dy=b.y-a.y,inv=1/std::max(.001f,hypotf(dx,dy));V2 off={-dy*inv*width*.5f,dx*inv*width*.5f};V col=rgb(color);auto v=[&](V2 p,float side){return Vert{V{p.x+off.x*side,1080-p.y-off.y*side,0},{0,0,1},col,{0,0,12,0}};};s.type.insert(s.type.end(),{v(a,1),v(a,-1),v(b,-1),v(a,1),v(b,-1),v(b,1)});}
}
void scene10(Scene&s,float t){using namespace optics;
 float split=step(t,2.2f,6.05f)*(1-step(t,11.72f,14.08f)),turn=step(t,.12f,4.9f)*(1-step(t,12.15f,14.70f));
 s.target=V{0,1.44f,0};s.eye=s.target+V{2.35f-.62f*turn,2.14f,14};s.height=6.10f+.37f*split;s.sun=V{-5,8,6};s.ambient=.68;s.fill=V{.79f,.87f,.96f};s.bgTop=rgb(0xe4e1d8);s.bgBottom=rgb(0xe5e1d6);
 s.box(V{0,-.43f,0},V{75,.18f,70},{0xe4e1d6});
 V axis=normalize(lerp(V{.41f,.27f,.86f},V{.89f,.30f,.37f},turn));V z=normalize(cross(V{0,1,0},axis)),x=normalize(cross(axis,z)),center={0,1.51f,0};
 M basis={{simd_make_float4(x,0),simd_make_float4(axis,0),simd_make_float4(z,0),simd_make_float4(center,1)}};
 float pitch[]={-.75f,-.52f,-.24f,.05f,.31f,.56f,.80f};float spread[]={-2.83f,-2.02f,-1.0f,0,.96f,1.98f,2.75f};V focus={0,0,0};int hero=t<7.85?2:t<10?3:5;
 s.push(basis);
 if(split>.45f)for(int i=-17;i<=17;i++){float y=i*.215f*split;s.rod(V{0,y,0},V{0,y+.085f,0},.011,{0x799497,4},5);}
 for(int i=0;i<7;i++){float amount=split;float y=pitch[i]+spread[i]*amount;if(i==hero)focus=pos(s.model,V{0,y+.04f,1.0f});
 s.at(V{0,y,0},[&]{switch(i){
 case 0:{rim(s,1.15,.77,.18,0x969c93);for(int k=0;k<6;k++){float a=TAU*k/6;s.at(V{.97f*cosf(a),.115f,.97f*sinf(a)},[&]{s.cyl(V{0,0,0},.061,.032,{0x39454a,2},16);s.box(V{0,.018f,0},V{.076f,.008f,.014f},{0xa7aa99});});}break;}
 case 1:{rim(s,1.27,.91,.32,0x313b41);for(int j=0;j<64;j++){float a=TAU*j/64;s.turn(a,V{0,1,0},[&]{s.box(V{1.265f,0,0},V{.057f,.26f,.053f},{0x566163,2});});}break;}
 case 2:lens(s,.949f,.30,0x497a85);break;
 case 3:{rim(s,1.14,.85,.15,0xbd744b);float iris=.21f+.39f*(.5f+.5f*cosf(t*2.35f));for(int j=0;j<9;j++){float a=TAU*j/9;auto p=[&](float r,float u,float h){return V{r*cosf(a+u),h,r*sinf(a+u)};};float h=.094f+j*.002f;s.quad(p(iris,-.05f,h),p(.99f,-.18f,h),p(1,.59f,h),p(iris,.65f,h),{blend(0xb86d3f,0xde9e5c,j*.09f),2});s.rod(p(iris,.64,h+.009f),p(1,.58,h+.009f),.010,{0x77513c},5);}break;}
 case 4:{rim(s,1.21,1.015,.215,0x374246);s.ring(V{0,.115f,0},1.214,1.16,.023,{0xc5ad79,2},72);break;}
 case 5:lens(s,1.023f,.36,0x588c88);break;
 case 6:{rim(s,1.29,1.04,.21,0x313d41);faceLabel(s,"NOCTURNE OPTICS",1.185f,.119f,.17f,.132f);faceLabel(s,"50 MM  F/2",1.18f,.119f,PI,.13f);s.ring(V{0,.115f,0},1.30,1.273,.025,{0x92988d,2},72);break;}}});}s.pop();
 s.flat("Inside the iris",93,151,91,1,0x263b40);s.flat("Nocturne 50 mm",99,210,33,0,0x40575b);
 if(t>6.05&&t<11.72){V v=pos(look(s.eye,s.target),focus);V2 anchor={960+v.x*1080/s.height,540-v.y*1080/s.height};float x=t<7.85?414:t<10?922:1320;V2 corner={x,852},end={x+91,852};rule(s,anchor,corner,2.1,0x516667);rule(s,corner,end,2.1,0x516667);
 s.flat(t<7.85?"Rear element":t<10?"Iris diaphragm":"Front element",x,914,43,4,0x294148);}
}
