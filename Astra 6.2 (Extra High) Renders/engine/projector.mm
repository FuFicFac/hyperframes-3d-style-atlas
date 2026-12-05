#import <Foundation/Foundation.h>
#import <Metal/Metal.h>
#import <MetalPerformanceShaders/MetalPerformanceShaders.h>
#include <fstream>
#include <iostream>
#include "form.hpp"
#include "../01-low-poly/scene.hpp"
#include "../02-paper-pop-up/scene.hpp"
#include "../03-neon-sign/scene.hpp"
#include "../04-soft-clay/scene.hpp"
#include "../05-tiny-diorama/scene.hpp"
#include "../06-blueprint-build/scene.hpp"
#include "../07-split-flap-board/scene.hpp"
#include "../08-voxel/scene.hpp"
#include "../09-spotlight-stage/scene.hpp"
#include "../10-exploded-view/scene.hpp"
struct Params{M vp,light;simd_float4 sun,eye,top,bottom,key,fill,settings;};
int main(int argc,char**argv){@autoreleasepool{
 if(argc!=8){fprintf(stderr,"projector STYLE WIDTH HEIGHT FIRST_FRAME COUNT FPS ASSET_DIR\n");return 2;}
 int style=atoi(argv[1]),W=atoi(argv[2]),H=atoi(argv[3]),first=atoi(argv[4]),count=atoi(argv[5]);float fps=atof(argv[6]);string dir=argv[7];
 std::ifstream(dir+"/font.metrics",std::ios::binary).read((char*)glyphs,sizeof glyphs);vector<char> pixels(4096*2048);std::ifstream(dir+"/font.raw",std::ios::binary).read(pixels.data(),pixels.size());
 id<MTLDevice> dev=MTLCreateSystemDefaultDevice();if(!dev){fprintf(stderr,"Metal device missing\n");return 3;}NSError*error=nil;
 NSString*src=[NSString stringWithContentsOfFile:@"engine/light.metal" encoding:NSUTF8StringEncoding error:&error];auto lib=[dev newLibraryWithSource:src options:nil error:&error];if(!lib){NSLog(@"%@",error);return 3;}
 auto queue=[dev newCommandQueue];auto texture=[&](MTLPixelFormat fmt,int w,int h,MTLTextureUsage usage,bool cpu=false,int samples=1){
 auto d=[MTLTextureDescriptor texture2DDescriptorWithPixelFormat:fmt width:w height:h mipmapped:NO];d.usage=usage;d.storageMode=cpu?MTLStorageModeShared:MTLStorageModePrivate;if(samples>1){d.textureType=MTLTextureType2DMultisample;d.sampleCount=samples;}return [dev newTextureWithDescriptor:d];};
 auto rw=MTLTextureUsageRenderTarget|MTLTextureUsageShaderRead;
 auto shadow=texture(MTLPixelFormatDepth32Float,1536,1536,rw),depth=texture(MTLPixelFormatDepth32Float,W,H,MTLTextureUsageRenderTarget,false,2);
 auto fonts=texture(MTLPixelFormatR8Unorm,4096,2048,MTLTextureUsageShaderRead,true);[fonts replaceRegion:MTLRegionMake2D(0,0,4096,2048) mipmapLevel:0 withBytes:pixels.data() bytesPerRow:4096];
 auto hdr=texture(MTLPixelFormatRGBA16Float,W,H,rw),glare=texture(MTLPixelFormatRGBA16Float,W,H,rw),blur=texture(MTLPixelFormatRGBA16Float,W,H,MTLTextureUsageShaderWrite|MTLTextureUsageShaderRead);
 auto msColor=texture(MTLPixelFormatRGBA16Float,W,H,MTLTextureUsageRenderTarget,false,2),msGlow=texture(MTLPixelFormatRGBA16Float,W,H,MTLTextureUsageRenderTarget,false,2);
 auto final=texture(MTLPixelFormatBGRA8Unorm,W,H,rw,true);
 auto pipeline=[&](NSString*vs,NSString*fs,int kind){auto d=[MTLRenderPipelineDescriptor new];d.vertexFunction=[lib newFunctionWithName:vs];if(fs)d.fragmentFunction=[lib newFunctionWithName:fs];if(kind!=2)d.depthAttachmentPixelFormat=MTLPixelFormatDepth32Float;
 if(kind==1){d.rasterSampleCount=2;for(int i=0;i<2;i++)d.colorAttachments[i].pixelFormat=MTLPixelFormatRGBA16Float;
 auto a=d.colorAttachments[0];a.blendingEnabled=YES;a.sourceRGBBlendFactor=MTLBlendFactorSourceAlpha;a.destinationRGBBlendFactor=MTLBlendFactorOneMinusSourceAlpha;a.sourceAlphaBlendFactor=MTLBlendFactorOne;a.destinationAlphaBlendFactor=MTLBlendFactorOneMinusSourceAlpha;}
 if(kind==2)d.colorAttachments[0].pixelFormat=MTLPixelFormatBGRA8Unorm;NSError*e=nil;auto pipe=[dev newRenderPipelineStateWithDescriptor:d error:&e];if(!pipe){NSLog(@"%@",e);exit(4);}return pipe;};
 auto shadows=pipeline(@"castVertex",nil,0),paint=pipeline(@"drawVertex",@"paint",1),finish=pipeline(@"fullVertex",@"finish",2);
 auto ds=[MTLDepthStencilDescriptor new];ds.depthCompareFunction=MTLCompareFunctionLessEqual;ds.depthWriteEnabled=YES;auto dep=[dev newDepthStencilStateWithDescriptor:ds];
 auto gaussian=[[MPSImageGaussianBlur alloc]initWithDevice:dev sigma:9.*W/1280.];gaussian.edgeMode=MPSImageEdgeModeClamp;
 vector<uint8_t> frame(W*H*4);id<MTLBuffer> vb=nil;Scene sc;sc.solid.reserve(250000);sc.type.reserve(2000);
 void(*scenes[])(Scene&,float)={scene01,scene02,scene03,scene04,scene05,scene06,scene07,scene08,scene09,scene10};
 for(int index=first;index<first+count;index++){@autoreleasepool{sc.solid.clear();sc.type.clear();scenes[style-1](sc,index/fps);auto ns=sc.solid.size(),nt=sc.type.size();size_t bytes=(ns+nt)*sizeof(Vert);if(!vb||vb.length<bytes)vb=[dev newBufferWithLength:(bytes/65536+2)*65536 options:MTLResourceStorageModeShared];
 memcpy(vb.contents,sc.solid.data(),ns*sizeof(Vert));if(nt)memcpy((char*)vb.contents+ns*sizeof(Vert),sc.type.data(),nt*sizeof(Vert));
 V l=normalize(sc.sun);M cam=look(sc.eye,sc.target),vp=simd_mul(ortho(sc.height*float(W)/H,sc.height,.05,130),cam);
 Params u={vp,simd_mul(ortho(sc.shadowWidth,sc.shadowWidth,.1,85),look(sc.lightTarget+l*32,sc.lightTarget)),simd_make_float4(l,0),simd_make_float4(sc.eye,1),simd_make_float4(sc.bgTop,0),simd_make_float4(sc.bgBottom,0),simd_make_float4(sc.key,0),simd_make_float4(sc.fill,0),{sc.ambient,sc.grain,sc.exposure,0}};
 auto command=[queue commandBuffer];auto sd=[MTLRenderPassDescriptor renderPassDescriptor];sd.depthAttachment.texture=shadow;sd.depthAttachment.loadAction=MTLLoadActionClear;sd.depthAttachment.clearDepth=1;sd.depthAttachment.storeAction=MTLStoreActionStore;auto se=[command renderCommandEncoderWithDescriptor:sd];[se setRenderPipelineState:shadows];[se setDepthStencilState:dep];[se setVertexBuffer:vb offset:0 atIndex:0];[se setVertexBytes:&u length:sizeof u atIndex:1];[se drawPrimitives:MTLPrimitiveTypeTriangle vertexStart:0 vertexCount:ns];[se endEncoding];
 auto rd=[MTLRenderPassDescriptor renderPassDescriptor];rd.depthAttachment.texture=depth;rd.depthAttachment.loadAction=MTLLoadActionClear;rd.depthAttachment.clearDepth=1;
 for(int i=0;i<2;i++){auto a=rd.colorAttachments[i];a.texture=i?msGlow:msColor;a.resolveTexture=i?glare:hdr;a.loadAction=MTLLoadActionClear;a.storeAction=MTLStoreActionMultisampleResolve;a.clearColor=MTLClearColorMake(0,0,0,0);}
 auto re=[command renderCommandEncoderWithDescriptor:rd];[re setRenderPipelineState:paint];[re setDepthStencilState:dep];[re setVertexBuffer:vb offset:0 atIndex:0];[re setVertexBytes:&u length:sizeof u atIndex:1];[re setFragmentBytes:&u length:sizeof u atIndex:1];[re setFragmentTexture:shadow atIndex:0];[re setFragmentTexture:fonts atIndex:1];[re drawPrimitives:MTLPrimitiveTypeTriangle vertexStart:0 vertexCount:ns];if(nt)[re drawPrimitives:MTLPrimitiveTypeTriangle vertexStart:ns vertexCount:nt];[re endEncoding];
 [gaussian encodeToCommandBuffer:command sourceTexture:glare destinationTexture:blur];auto fd=[MTLRenderPassDescriptor renderPassDescriptor];fd.colorAttachments[0].texture=final;fd.colorAttachments[0].storeAction=MTLStoreActionStore;
 auto fe=[command renderCommandEncoderWithDescriptor:fd];[fe setRenderPipelineState:finish];[fe setFragmentBytes:&u length:sizeof u atIndex:1];[fe setFragmentTexture:hdr atIndex:0];[fe setFragmentTexture:blur atIndex:1];[fe drawPrimitives:MTLPrimitiveTypeTriangle vertexStart:0 vertexCount:3];[fe endEncoding];[command commit];[command waitUntilCompleted];if(command.error){NSLog(@"%@",command.error);return 5;}
 [final getBytes:frame.data() bytesPerRow:W*4 fromRegion:MTLRegionMake2D(0,0,W,H) mipmapLevel:0];if(fwrite(frame.data(),1,frame.size(),stdout)!=frame.size())return 6;
 }}return 0;}}

