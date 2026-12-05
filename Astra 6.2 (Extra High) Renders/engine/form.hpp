#pragma once
#include <simd/simd.h>
#include <vector>
#include <array>
#include <map>
#include <string>
#include <cmath>
#include <algorithm>
#include <cstdint>
using namespace simd;
using V=simd_float3; struct V2 {float x,y; V2& operator+=(V2 b){x+=b.x;y+=b.y;return *this;} V2& operator/=(float s){x/=s;y/=s;return *this;}}; using M=simd_float4x4;
using std::vector; using std::string;
constexpr float PI=3.14159265359f,TAU=2*PI;
float sat(float x){return std::clamp(x,0.f,1.f);}
float ease(float x){x=sat(x);return x*x*(3-2*x);}
float step(float t,float a,float b){return ease((t-a)/(b-a));}
float mixf(float a,float b,float p){return a+(b-a)*p;}
V lerp(V a,V b,float p){return a+(b-a)*p;}
float hash1(int i){uint32_t h=(uint32_t)i*747796405u+2891336453u;h=((h>>((h>>28u)+4u))^h)*277803737u;return float((h>>22u)^h)/4294967295.f;}
V rgb(unsigned c){return V{float(c>>16&255),float(c>>8&255),float(c&255)}/255.f;}
M ident(){return matrix_identity_float4x4;}
M shift(V p){M m=ident();m.columns[3]=simd_make_float4(p,1);return m;}
M scale(V p){M m=ident();m.columns[0].x=p.x;m.columns[1].y=p.y;m.columns[2].z=p.z;return m;}
M rot(float a,V axis){return simd_matrix4x4(simd_quaternion(a,normalize(axis)));}
V pos(M m,V p){return simd_make_float3(simd_mul(m,simd_make_float4(p,1)));}
M look(V eye,V aim,V up={0,1,0}){V f=normalize(aim-eye),r=normalize(cross(f,up)),u=cross(r,f);M m={{{r.x,u.x,-f.x,0},{r.y,u.y,-f.y,0},{r.z,u.z,-f.z,0},{-dot(r,eye),-dot(u,eye),dot(f,eye),1}}};return m;}
M ortho(float w,float h,float n,float f){M m=ident();m.columns[0].x=2/w;m.columns[1].y=2/h;m.columns[2].z=1/(n-f);m.columns[3].z=n/(n-f);return m;}
struct Vert{V p,n,c;simd_float4 data;}; // uv, material mode, emissive level
struct Glyph{float u,v,w,h,left,top,adv;}; Glyph glyphs[6][128];
struct Surface{unsigned color;float mode=0,glow=0;};
struct Scene{
 vector<Vert> solid,type;M model=ident();vector<M> history;
 V eye={6,5,12},target={0,1,0},sun={-5,9,5},lightTarget={0,0,0},bgTop=rgb(0xd6d1c3),bgBottom=rgb(0xa89e92),key={1,.93f,.82f},fill={.64f,.73f,.83f};
 float height=9,shadowWidth=24,ambient=.55f,grain=.008f,exposure=1;bool screen=false;
 void push(M next){history.push_back(model);model=simd_mul(model,next);}
 void pop(){model=history.back();history.pop_back();}
 template<class F>void at(V p,F fn){push(shift(p));fn();pop();}
 template<class F>void turn(float a,V axis,F fn){push(rot(a,axis));fn();pop();}
 template<class F>void size(V s,F fn){push(scale(s));fn();pop();}
 void triN(V a,V b,V c,V na,V nb,V nc,Surface mat){
   M m=model;V col=rgb(mat.color);auto normal=[&](V q){auto v=simd_make_float3(m.columns[0]),w=simd_make_float3(m.columns[1]),z=simd_make_float3(m.columns[2]);return normalize(q.x*v/std::max(.000001f,dot(v,v))+q.y*w/std::max(.000001f,dot(w,w))+q.z*z/std::max(.000001f,dot(z,z)));};
   simd_float4 d={0,0,mat.mode,mat.glow};solid.push_back({pos(m,a),normal(na),col,d});solid.push_back({pos(m,b),normal(nb),col,d});solid.push_back({pos(m,c),normal(nc),col,d});
 }
 void tri(V a,V b,V c,Surface mat){V n=cross(b-a,c-a);if(length_squared(n)<1e-13)return;n=normalize(n);triN(a,b,c,n,n,n,mat);}
 void quad(V a,V b,V c,V d,Surface mat){tri(a,b,c,mat);tri(a,c,d,mat);}
 void box(V p,V s,Surface mat){V a=p-s/2,b=p+s/2;V v[8]={{a.x,a.y,a.z},{b.x,a.y,a.z},{b.x,b.y,a.z},{a.x,b.y,a.z},{a.x,a.y,b.z},{b.x,a.y,b.z},{b.x,b.y,b.z},{a.x,b.y,b.z}};for(auto f:std::array<std::array<int,4>,6>{{{4,5,6,7},{1,0,3,2},{7,6,2,3},{0,1,5,4},{5,1,2,6},{0,4,7,3}}})quad(v[f[0]],v[f[1]],v[f[2]],v[f[3]],mat);}
 void lathe(V p,vector<V2> profile,int seg,Surface mat,bool smooth=true){at(p,[&]{for(int j=1;j<profile.size();j++){auto a=profile[j-1],b=profile[j];for(int i=0;i<seg;i++){float l=TAU*i/seg,r=TAU*(i+1)/seg;V u={cosf(l),0,sinf(l)},v={cosf(r),0,sinf(r)},y={0,1,0};V A=u*a.x+y*a.y,B=v*a.x+y*a.y,C=v*b.x+y*b.y,D=u*b.x+y*b.y;V n=normalize(u*(b.y-a.y)+y*(a.x-b.x)),k=normalize(v*(b.y-a.y)+y*(a.x-b.x));if(smooth){triN(A,C,B,n,k,k,mat);triN(A,D,C,n,n,k,mat);}else{quad(A,D,C,B,mat);}}}});}
 void cyl(V p,float r,float h,Surface m,int n=32){lathe(p,{{0,-h/2},{r,-h/2},{r,h/2},{0,h/2}},n,m);}
 void ring(V p,float ro,float ri,float h,Surface m,int n=64){lathe(p,{{ri,-h/2},{ro,-h/2},{ro,h/2},{ri,h/2},{ri,-h/2}},n,m);}
 void ball(V p,V radii,Surface m,int n=20,int k=12,bool flat=false,float lump=0,int seed=0){at(p,[&]{auto point=[&](int i,int j){float a=TAU*i/n,b=PI*(float(j)/k-.5f);V q={cosf(a)*cosf(b),sinf(b),sinf(a)*cosf(b)};float d=1+lump*(sinf(3*q.x+5*q.z+seed)*sinf(4*q.y-3*q.z)+.4f*cosf(8*q.x+2*q.y));return q*d;};for(int j=0;j<k;j++)for(int i=0;i<n;i++){V a=point(i,j),b=point(i+1,j),c=point(i+1,j+1),d=point(i,j+1);if(flat){quad(a*radii,d*radii,c*radii,b*radii,m);}else{auto N=[&](V q){return normalize(q/radii);};triN(a*radii,d*radii,c*radii,N(a),N(d),N(c),m);triN(a*radii,c*radii,b*radii,N(a),N(c),N(b),m);}}});}
 void rod(V a,V b,float r,Surface m,int sides=8,float end=-1){V dy=b-a;float len=length(dy);if(len<.0001)return;V y=dy/len,x=normalize(cross(fabs(y.z)<.85f?V{0,0,1}:V{1,0,0},y)),z=cross(x,y);M axis={{simd_make_float4(x,0),simd_make_float4(y,0),simd_make_float4(z,0),simd_make_float4(a,1)}};push(axis);lathe({0,0,0},{{0,0},{r,0},{end<0?r:end,len},{0,len}},sides,m);pop();}
 void path(const vector<V>& p,float r,Surface m,int sides=8){for(int i=1;i<p.size();i++)rod(p[i-1],p[i],r,m,sides);}
 void card(vector<V2> outline,float z,float dep,Surface front,Surface edge){ // convex face or star-shaped fan about centroid
 V2 ctr={0,0};for(auto q:outline)ctr+=q;ctr/=float(outline.size());for(int i=0;i<outline.size();i++){auto p=outline[i],q=outline[(i+1)%outline.size()];V a={p.x,p.y,z},b={q.x,q.y,z},o={ctr.x,ctr.y,z},d={0,0,dep};tri(o+d,a+d,b+d,front);tri(o,b,a,front);quad(a,b,b+d,a+d,edge);}}
 void discXY(V p,float r,float d,Surface m,int n=48){at(p,[&]{turn(PI/2,V{1,0,0},[&]{cyl({0,0,0},r,d,m,n);});});}
 float textWidth(const string&s,int f,float h){float total=0;for(unsigned char ch:s)if(ch<128)total+=glyphs[f][ch].adv*h;return total;}
 void text(const string&s,V org,float h,int font,Surface mat,float align=0,float clipLo=-2,float clipHi=2){
 float cursor=org.x-align*textWidth(s,font,h);V col=rgb(mat.color);
 for(unsigned char c:s){if(c>=128)continue;auto g=glyphs[font][c];float t=g.top,b=t-g.h;float hi=std::min(t,clipHi),lo=std::max(b,clipLo);
 if(hi>lo && g.w>0){float x=cursor+g.left*h,y=org.y,z=org.z;auto point=[&](float px,float py,float u,float v){return Vert{pos(model,V{px,py,z}),{0,0,1},col,{u,v,screen?11.f:10.f,mat.glow}};};
 float v0=g.v+(t-hi)*96/2048.f,v1=g.v+(t-lo)*96/2048.f,u1=g.u+g.w*96/4096.f;
 auto a=point(x,y+lo*h,g.u,v1),bb=point(x+g.w*h,y+lo*h,u1,v1),cc=point(x+g.w*h,y+hi*h,u1,v0),dd=point(x,y+hi*h,g.u,v0);type.insert(type.end(),{a,bb,cc,a,cc,dd});}cursor+=g.adv*h;}}
 void flat(const string&s,float x,float y,float px,int f,unsigned color,float align=0){M old=model;model=ident();screen=true;text(s,{x,1080-y,0},px,f,{color},align);screen=false;model=old;}
};
struct Hold{Scene&s;Hold(Scene&sc,M m):s(sc){s.push(m);}~Hold(){s.pop();}};
unsigned blend(unsigned a,unsigned b,float k){V v=lerp(rgb(a),rgb(b),sat(k))*255;return (int(v.x)<<16)|(int(v.y)<<8)|int(v.z);}
void stroke(Scene&s,vector<V> p,float width,Surface ink,float f=1){if(f<=0)return;float total=0;for(int i=1;i<p.size();i++)total+=length(p[i]-p[i-1]);float left=total*sat(f);for(int i=1;i<p.size()&&left>0;i++){float l=length(p[i]-p[i-1]);if(l>0)s.rod(p[i-1],lerp(p[i-1],p[i],std::min(1.f,left/l)),width,ink);left-=l;}}

