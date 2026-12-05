namespace relay{
const string belt=" ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-";
struct Drum{char prev,next;float turn;};
int ind(char c){return int(belt.find(c));}
Drum spin(char from,char to,float since,float speed){int n=belt.size(),a=ind(from),b=ind(to),distance=(b-a+n)%n;
 if(since<=0||!distance)return {from,from,0};float d=since*speed;if(d>=distance)return {to,to,0};int k=int(d);return {belt[(a+k)%n],belt[(a+k+1)%n],ease(d-k)*PI};}
void half(Scene&s,char ch,bool top,float angle,float z,unsigned board,unsigned fg){
 s.at(V{0,0,z},[&]{s.turn(angle,V{1,0,0},[&]{float sign=top?1.f:-1.f;s.box(V{0,sign*.142f,0},V{.376f,.277f,.022f},{board,2});
 s.text(string(1,ch),V{0,-.226f,.015f},.63f,3,{fg},.5,top?.361f:-1.f,top?2.f:.353f);});});}
}
void scene07(Scene&s,float t){using namespace relay;
 s.target=V{0,.03f,0};s.eye=V{-1.8f+1.80f*step(t,0,6)+.34f*step(t,10,15),.63f-.45f*step(t,0,8),16};s.height=6.66f-.27f*step(t,0,8);s.ambient=.69;s.sun=V{-6,6,5};s.bgTop=rgb(0x222d31);s.bgBottom=rgb(0x566269);
 for(float x:{-3.64f,3.64f}){s.rod(V{x,1.75f,-.21f},V{x,5,-.22f},.047,{0x525d58,2});s.box(V{x,2.02f,-.22f},V{.29f,.28f,.41f},{0x353c3f,2});}
 s.box(V{0,0,-.15f},V{10.43f,4.41f,.53f},{0x71786a,2});s.box(V{0,0,.115f},V{10.28f,4.25f,.14f},{0x273532,2});
 s.box(V{0,1.57f,.21f},V{9.95f,.77f,.12f},{0xbcb699,2});s.text("The Night Post",V{-4.65f,1.40f,.284f},.48,4,{0x232f2e});s.text("DEPARTURES",V{3.81f,1.47f,.29f},.27,3,{0x343e38},1);
 s.discXY(V{4.39f,1.57f,.32f},.31,.065,{0x444d44,2},32);s.discXY(V{4.39f,1.57f,.37f},.258,.026,{0xe3d9b7},32);
 for(int i=0;i<12;i++){float a=TAU*i/12;s.rod(V{4.39f+.205f*sinf(a),1.57f+.205f*cosf(a),.396f},V{4.39f+.233f*sinf(a),1.57f+.233f*cosf(a),.396f},.011,{0x444b42},5);}float a=t/60*TAU;s.rod(V{4.39f,1.57f,.40f},V{4.39f+.19f*sinf(a),1.57f+.19f*cosf(a),.40f},.013,{0xb0523b},6);s.rod(V{4.39f,1.57f,.41f},V{4.27f,1.68f,.41f},.019,{0x333c3a},6);
 float start[]={-4.54f,-2.37f,1.67f};string labels[]={"TIME","DESTINATION","STATUS"};for(int g=0;g<3;g++)s.text(labels[g],V{start[g]-.18f,.885f,.25f},.207,2,{0xc2c2a8});
 string data[3][3]={{"2340","OSTEND  ","OPEN "},{"2355","ANTWERP ","WAIT "},{"0010","CALAIS  ","WAIT "}};string update[3]={"GONE ","BOARD","OPEN "};
 for(int j=0;j<3;j++){float y=.455f-j*.87f;s.box(V{0,y,.221f},V{9.8f,.718f,.076f},{0x192225});
 for(int g=0;g<3;g++)for(int i=0;i<data[j][g].size();i++){float x=start[g]+.422f*i;char c=data[j][g][i];float at=.55f+j*.66f+g*.13f+i*.059f;Drum f=spin(' ',c,t-at,15.1f+.24f*((i+j)%4));if(g==2&&t>8.1f+j*.68f+i*.082f)f=spin(c,update[j][i],t-8.1f-j*.68f-i*.082f,14.6f);
 s.at(V{x,y,.274f},[&]{unsigned fg=g==2&&j==0?0xffcc83:0xe9e4cc;half(s,f.next,true,0,0,0x333a3b,fg);half(s,f.prev,false,0,0,0x262e30,fg);
 if(f.turn>0){bool top=f.turn<PI/2;half(s,top?f.prev:f.next,top,top?f.turn:f.turn-PI,.033f,top?0x414748:0x343b3c,fg);}
 for(int side:{-1,1})s.box(V{side*.184f,0,.024f},V{.029f,.065f,.06f},{0x637069,2});});}
 for(int k=0;k<3;k++){unsigned c=k==0?0xde9a55:k==1?0x86bca1:0xcd6d59;bool on=k==((j+int(t>9.1f+j*.6f))%3);s.discXY(V{4.15f+k*.20f,y,.295f},.063,.046,{on?c:0x414c45u,2,on?.46f:0.f},12);}}
 s.text("NIGHT SERVICE",V{-4.68f,-1.83f,.25f},.19,2,{0xadad95});s.text("LOCAL TIME",V{4.67f,-1.83f,.25f},.19,2,{0xadad95},1);
}
