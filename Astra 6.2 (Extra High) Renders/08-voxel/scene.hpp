namespace pixels{
struct Cell{int x,y,z;unsigned col;float order;};
bool oval(float x,float y,float z,float a,float b,float c){return x*x/(a*a)+y*y/(b*b)+z*z/(c*c)<1;}
vector<Cell> carve(){vector<Cell> bird;
 for(int x=-20;x<17;x++)for(int y=0;y<23;y++)for(int z=-6;z<=6;z++){
 bool head=oval(x+4,y-15,z,6.05f,5.1f,4.25f),body=oval(x-(9-y)*.41f,y-9,z,5.08f,7.6f,4.01f);
 bool tail=x>3&&x<13&&fabsf(y-(8.3f-(x-3)*.59f))<1.65f&&abs(z)<3;
 bool beak=x<-7&&x>=-18&&fabsf(y-(14.5f+.06f*(x+8)))<.20f+float(x+18)*.135f&&abs(z)<.5f+float(x+18)*.135f;
 bool foot=(y==1||y==2)&&(x==0||x==3)&&abs(z)<=2;if(!(head||body||tail||beak||foot))continue;
 unsigned c=0x177b83;float r=hash1(x*847+y*53+z);
 if(foot)c=0xbf5b37;else if(beak)c=y>14?0x28454c:0x765d4d;else if(head){
 c=y>16?(r>.72?0x69c4c6:r>.32?0x159baf:0x258395):0x286f78;
 if(y<15&&x<-2)c=0xe2954c;if(y<=12&&x<-3)c=0xefe0ac;
 if(abs(z)>=2&&x>=-8&&x<=-5&&y>=15&&y<=16)c=0x192b34;
 if(abs(z)>=3&&x==-7&&y==16)c=0xf9eed0;
 if(abs(z)>=3&&x>=-3&&x<=-1&&y==15)c=0xf0d3a3;
 }else if(tail)c=r>.47?0x1b7586:0x294e60;
 else{c=x<(10-y)*.39f+1? (r>.42?0xde823e:0xc9703c):0x146a7a;
 if(y>6&&y<13&&x>-.5f&&abs(z)>=2)c=((x+2*y)%5==0)?0x66b7b2:((x+y)%3?0x267e8c:0x24596c);
 if(x>2&&abs(z)<2&&y>8)c=0x40a7b4;}
 bird.push_back({x,y,z,c,.022f*(y+abs(x+1))+.31f*r});}return bird;}
}
void scene08(Scene&s,float t){using namespace pixels;
 static const auto bird=carve();constexpr float cell=.196f;s.target=V{-.65f,2.01f,0};s.eye=s.target+V{2.9f-5.15f*step(t,0,15),2.05f,13};s.height=6.8f-.47f*step(t,4,11);s.sun=V{-5,8,6};s.ambient=.72;s.fill=V{.66f,.83f,.88f};s.bgTop=rgb(0xd9dfcc);s.bgBottom=rgb(0xe8ead7);
 s.box(V{0,-.19f,0},V{160,.30f,140},{0xd4ddc8});
 // Branch and the isolated pool use the same integer grid as the animal.
 float base=.58f;for(int x=-17;x<18;x++)for(int z=-6;z<=6;z++){float d=(x*x)/304.f+(z*z)/42.f;if(d>1)continue;float wave=fabsf(sqrtf((x+8.f)*(x+8.f)+z*z)-fmodf(std::max(0.f,t-8.4f)*6,25.f));unsigned c=wave<1&&t>8.4?0xaed9cc:blend(0x74aeb0,0xacc9ba,.46f*hash1(x*72+z));s.box(V{x*cell,.02f,z*cell+1.14f},V{cell*.97f,.16f,cell*.97f},{c});}
 for(int x=-9;x<=14;x++){int y=std::max(0,(x-4)/5);for(int z=-1;z<=1;z++){s.box(V{x*cell,.36f+y*cell,z*cell},V{cell*.98f,cell*.98f,cell*.98f},{blend(0x705c4c,0x9f765a,hash1(x+z))});}if(x>3&&x<10)s.box(V{x*cell,.36f+(x-3)*cell,(x-4)*cell*.38f},V{cell*.96f,cell*.96f,cell*.96f},{0x82664f});}
 for(auto a:bird){float p=step(t,.38f+a.order*5.6f,1.62f+a.order*5.6f);int id=a.x*911+a.y*107+a.z*7;V home={a.x*cell+.52f,base+a.y*cell,a.z*cell};V d={3.4f*(hash1(id)-.5f),1.2f+2.3f*hash1(id+9),3.4f*(hash1(id+4)-.5f)};float w=cell*.951f*(.45f+.55f*p);
 V cloud={-3.1f+7.85f*hash1(id+103),1.18f+2.72f*hash1(id+176),2.95f*(hash1(id+88)-.5f)}; V here=lerp(cloud,home,p)+d*.18f*sinf(PI*p);float q=step(t,7.5f+(a.x+18)*.085f,8.0f+(a.x+18)*.085f);unsigned color=blend(blend(0x557d82,0x94a196,hash1(id+13)),a.col,.50f+.50f*q);
 if(p>.998)s.box(here,V{w,w,w},{color});else s.at(here,[&]{s.turn((1-p)*(1.25f+hash1(id)*1.5f),V{.3f,1,.5f},[&]{s.box(V{0,0,0},V{w,w,w},{color});});});}
 for(int j=0;j<2;j++)for(int k=0;k<3;k++){float x=(5+k+j)*cell;s.box(V{x,.15f,cell*j},V{cell*.97f,.32f,cell*.97f},{0x7d6652});}
 // A fish disrupts the last quiet row of water cells.
 float swim=step(t,8.2,13);for(int x=-2;x<=2;x++)for(int z=-1;z<=1;z++){if(abs(x)+abs(z)>2)continue;s.box(V{-2.6f+swim*2.1f+cell*x,.146f,1.22f+cell*z},V{cell*.88f,.09f,cell*.88f},{x==2?0xc76c46u:0xde9757u});}
 s.flat("Kingfisher",100,140,92,1,0x244b55);s.flat(t<6?"A bird, one cell at a time.":t<9.8?"Colour finds the wing.":"A ripple gives the fish away.",103,198,30,0,0x31585c);
}
