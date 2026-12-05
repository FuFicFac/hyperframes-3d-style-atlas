#include <metal_stdlib>
using namespace metal;
struct Vertex{float3 p,n,c;float4 data;};
struct Params{float4x4 vp,light;float4 sun,eye,top,bottom,key,fill,settings;};
struct Vary{float4 p[[position]];float3 w,n,col;float4 data,ls;};
vertex Vary drawVertex(uint i[[vertex_id]],const device Vertex*v[[buffer(0)]],constant Params&u[[buffer(1)]]){
 Vertex a=v[i];Vary o;o.p=a.data.z>=11?float4(a.p.x/960-1,a.p.y/540-1,0,1):u.vp*float4(a.p,1);o.w=a.p;o.n=a.n;o.col=a.c;o.data=a.data;o.ls=u.light*float4(a.p,1);return o;}
vertex float4 castVertex(uint i[[vertex_id]],const device Vertex*v[[buffer(0)]],constant Params&u[[buffer(1)]]){return u.light*float4(v[i].p,1);}
struct Out{half4 image[[color(0)]];half4 glare[[color(1)]];};
float noise(float2 uv){return fract(sin(dot(uv,float2(12.9898,78.233)))*43758.5453);}
fragment Out paint(Vary v[[stage_in]],constant Params& u[[buffer(1)]],depth2d<float> shadow[[texture(0)]],texture2d<float> letters[[texture(1)]]){
 constexpr sampler sam(coord::normalized,filter::linear,address::clamp_to_edge,compare_func::less_equal);
 constexpr sampler fontS(coord::normalized,filter::linear,address::clamp_to_edge);
 float mode=v.data.z;float3 c=pow(max(v.col,0.0001),float3(2.2)),n=normalize(v.n),sun=normalize(u.sun.xyz),e=normalize(u.eye.xyz-v.w);
 float alpha=1.; if(mode==12)return {half4(half3(c),1),half4(0)}; if(mode==5)return {half4(half3(c),.071h),half4(0)}; if(mode>=10){alpha=letters.sample(fontS,v.data.xy).r;if(alpha<.22)discard_fragment();return {half4(half3(c),half(alpha)),half4(0)};}
 float3 sp=v.ls.xyz/v.ls.w;float2 st=sp.xy*float2(.5,-.5)+.5;float vis=1.;
 if(all(st>0.)&&all(st<1.)&&sp.z>0&&sp.z<1){
 float angle=dot(n,sun);float bias=.00035+.0012*(1.-saturate(angle));vis=0;
 for(int j=-1;j<=1;j++)for(int k=-1;k<=1;k++){vis+=shadow.sample_compare(sam,st+float2(k,j)*.00084,sp.z-bias)/9.;}}
 float nd=saturate(dot(n,sun));float hemi=.48+.52*(n.y*.5+.5);
 float3 light=u.settings.x*(u.fill.xyz*.52+hemi*.62)+u.key.xyz*nd*vis*.84;
 float3 halfV=normalize(e+sun);float spec=pow(saturate(dot(halfV,n)),mode==2?48.:28.);
 float rim=pow(1.-saturate(dot(abs(dot(n,e))<.00001?n:faceforward(n,-e,n),e)),3.);
 float3 surface=c*light + u.key.xyz*spec*vis*(mode==2?.50:mode==3?.085:.017);
 if(mode==2){float3 refl=reflect(-e,n);float strip=exp(-pow((refl.y-.38)*6.,2.))+.42*exp(-pow((refl.x+.51)*9.,2.));surface+=c*(strip*.55+rim*.19);}
 if(mode==3){float a=sin(122*v.w.x+5*sin(18*v.w.y)+14*v.w.z);surface*=1.+.018*a;surface+=c*rim*.10;}
 if(mode==4)surface=c;surface+=c*v.data.w;
 return {half4(half3(max(surface,0.)),1),half4(half3(c*v.data.w),1)};}
struct Full{float4 p[[position]];float2 uv;};
vertex Full fullVertex(uint i[[vertex_id]]){float2 uv=float2((i<<1)&2,i&2);return {float4(uv*float2(2,-2)+float2(-1,1),0,1),uv};}
fragment half4 finish(Full v[[stage_in]],constant Params&u[[buffer(1)]],texture2d<float> base[[texture(0)]],texture2d<float> bloom[[texture(1)]]){
 constexpr sampler s(coord::normalized,filter::linear,address::clamp_to_edge);float4 image=base.sample(s,v.uv);
 float q=smoothstep(0.,1.,v.uv.y);float3 bg=mix(pow(u.top.xyz,float3(2.2)),pow(u.bottom.xyz,float3(2.2)),q);
 float3 col=mix(bg,image.rgb,image.a)+bloom.sample(s,v.uv).rgb*.48;
 col=pow(max(col*u.settings.z,0.),float3(1./2.2));col=col/(1.+max(col-0.89,0.)*.78);
 float2 d=(v.uv-.5)*float2(1,.77);col*=1.-.12*dot(d,d);col+=(noise(v.p.xy)-.5)*u.settings.y;return half4(half3(col),1);}

