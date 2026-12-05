namespace putty {
void leaf(Scene&s,V p,float a,float size){s.at(p,[&]{s.turn(a,V{0,1,0},[&]{s.size(V{size,size,size},[&]{
 s.ball(V{0,0,0},V{.89f,.11f,.4f},{0x52987c,3},18,8,false,.042);s.path({V{-.82f,.045f,0},V{-.19f,.13f,0},V{.75f,.065f,0}},.020,{0xa6c48a,3});
 for(int i=-2;i<=2;i++)for(int j:{-1,1})s.rod(V{i*.21f,.13f,0},V{i*.21f+.14f,.081f,.28f*j},.011,{0x87b78c,3},5);});});});}
}
void scene04(Scene&s,float t){using namespace putty;
 float stop=floorf(t*15)/15,roll=step(stop,.7f,5.0f),grow=step(stop,4.65f,8.6f),go=step(stop,9.1f,14.4f);
 s.eye=V{3.6f-.95f*step(t,0,15),3.7f,14};s.target=V{.14f,.94f,0};s.height=5.80f-.34f*step(t,3,9);s.sun=V{-4,8,6};s.ambient=.79f;s.fill=V{.98f,.81f,.82f};s.bgTop=rgb(0xf5c397);s.bgBottom=rgb(0xf0c6a1);
 s.box(V{0,-.20f,0},V{60,.4f,60},{0xe9b88c,3});leaf(s,V{-3.7f,.09f,-1.3f},-.44f,1.26);leaf(s,V{3.37f,.09f,1.5f},-.64f,1.17);leaf(s,V{3.6f,.09f,1.95f},.36f,.75);
 for(int i=0;i<17;i++){float x=-4+8*hash1(i+26),z=-2.7+5.2*hash1(i+229);if(abs(x)<2.7&&abs(z)<1.5)continue;float r=.04f+.11f*hash1(2*i);s.ball(V{x,r*.4f,z},V{r,r*.62f,r*.8f},{i%2?0xa97c68u:0xde8c71u,3},8,5,false,.065);}
 float x=-1.3f+1.1f*roll+.93f*go, wob=.012f*sinf(stop*82);s.at(V{x,0,0},[&]{
 float crawl=.08f*sinf(stop*5.6f)*grow;Surface mint{0x78b990,3},navy{0x263b38,3};
 s.ball(V{.15f+grow*.24f,.26f+grow*.05f,0},V{.56f+1.05f*grow+crawl,.26f+.085f*grow,.37f+wob},mint,34,16,false,.046,1);
 float hx=.42f+1.05f*grow+crawl,hy=.32f+.64f*grow+.045f*sinf(stop*3)*grow;
 s.ball(V{hx,hy-.10f,0},V{.43f+.07f*grow,.27f+.22f*grow,.35f},mint,32,16,false,.035,3);
 for(int i:{-1,1}){float z=i*.207f;V root={hx+.07f,hy+.21f,z},tip={hx+.18f+.12f*i+.08f*sinf(stop*2+i),hy+.26f+grow*(.57f+.09f*i),z+i*.075f};s.rod(root,tip,.066f,{0x80bc91,3},10,.048);s.ball(tip,V{.135f,.15f,.125f},{0xf4dfaa,3},17,10,false,.028);s.ball(tip+V{.045f,.003f,.094f},V{.061f,.071f,.037f},navy,15,9);}
 if(grow>.01){vector<V> smile;for(int i=0;i<14;i++){float q=i/13.f;smile.push_back(V{hx+.17f+.26f*q,hy-.1f-.06f*sinf(PI*q),.305f-.11f*q});}s.path(smile,.024f,{0x51584c,3});}
 float shellY=.71f+.52f*roll+.05f*sinf(stop*4)*grow;
 s.at(V{-.29f,shellY,-.015f},[&]{s.turn(-3.35f*(1-roll)+.035f*sinf(stop*4)*grow,V{0,0,1},[&]{
 s.ball(V{0,0,0},V{.78f+.24f*roll, .70f+.28f*roll,.54f},{0xd76b64,3},38,21,false,.042,int(stop*15)%3);
 vector<V> spiral;for(int i=0;i<=92;i++){float q=i/92.f,a=q*TAU*1.77f+.40f,r=(.045f+.79f*q)*( .60f+.40f*roll);spiral.push_back(V{r*cosf(a),r*sinf(a),.56f*sqrtf(std::max(0.f,1-r*r))});}s.path(spiral,.119f,{0xf19870,3},9);
 for(int i=0;i<6;i++){vector<V> print;for(int j=0;j<17;j++){float a=-.86f+1.7f*j/16;print.push_back(V{-.42f+(.16f+i*.021f)*sinf(a),.39f+(.15f+i*.019f)*cosf(a),.409f});}s.path(print,.008,{0xc66b65,3},5);}});});
 });
 s.flat("Shell game",100,150,99,1,0x553d3b);s.flat(t<5.2?"Roll a coil.":t<9.2?"Wake the clay.":"Take the garden slowly.",103,206,32,0,0x644844);
}
