// How long the graphics chip stands still when one drawing step has to wait for the step before. No Unreal in it: ./app.sh waits
// From Codex's probe of 25 December 2026, with one more case: the same waits while a second queue keeps the chip busy.
#import <Foundation/Foundation.h>
#import <Metal/Metal.h>
#include <stdatomic.h>
#include <stdbool.h>

enum { Steps = 150, Rounds = 9, Cases = 4 };
static NSString *const Names[Cases] = {@"no wait of our own", @"wait before the pixels", @"wait before the corners", @"the same, chip kept busy"};

static NSString *const Shaders = @"#include <metal_stdlib>\n"
	"using namespace metal;\n"
	"struct Out { float4 at [[position]]; };\n"
	"vertex Out corners(uint n [[vertex_id]]) { return {float4(n == 1 ? 3 : -1, n == 2 ? 3 : -1, .5, 1)}; }\n"
	"fragment float4 pixels(Out o [[stage_in]]) { float s = 0; for (int i = 0; i < 40; i++) s += sin(o.at.x * float(i)); return float4(s); }\n"
	"kernel void load(device float *out [[buffer(0)]], uint n [[thread_position_in_grid]]) { float s = n; for (int i = 0; i < 2000; i++) s = sin(s + float(i)); out[n] = s; }\n";

static id<MTLTexture> Picture(id<MTLDevice> chip, MTLPixelFormat format)
{
	MTLTextureDescriptor *about = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:format width:1072 height:603 mipmapped:NO];
	about.usage = MTLTextureUsageRenderTarget | MTLTextureUsageShaderRead;
	about.storageMode = MTLStorageModePrivate;
	return [chip newTextureWithDescriptor:about];
}

static int Fail(NSString *what, NSError *error)
{
	fprintf(stderr, "%s: %s\n", what.UTF8String, error.localizedDescription.UTF8String ?: "no reason given");
	return 1;
}

int main(void)
{
	@autoreleasepool
	{
		id<MTLDevice> chip = MTLCreateSystemDefaultDevice();
		if (!chip) return Fail(@"No Metal here", nil);
		NSError *error = nil;
		id<MTLLibrary> library = [chip newLibraryWithSource:Shaders options:nil error:&error];
		if (!library) return Fail(@"The shaders do not compile", error);
		id<MTLTexture> colour = Picture(chip, MTLPixelFormatRGBA16Float), depth = Picture(chip, MTLPixelFormatDepth32Float_Stencil8);

		MTLRenderPipelineDescriptor *about = [MTLRenderPipelineDescriptor new];
		about.vertexFunction = [library newFunctionWithName:@"corners"];
		about.fragmentFunction = [library newFunctionWithName:@"pixels"];
		about.colorAttachments[0].pixelFormat = colour.pixelFormat;
		about.depthAttachmentPixelFormat = about.stencilAttachmentPixelFormat = depth.pixelFormat;
		id<MTLRenderPipelineState> drawing = [chip newRenderPipelineStateWithDescriptor:about error:&error];
		if (!drawing) return Fail(@"No drawing pipeline", error);
		id<MTLComputePipelineState> loading = [chip newComputePipelineStateWithFunction:[library newFunctionWithName:@"load"] error:&error];
		if (!loading) return Fail(@"No load pipeline", error);

		MTLRenderPassDescriptor *step = [MTLRenderPassDescriptor renderPassDescriptor];
		step.colorAttachments[0].texture = colour;
		step.depthAttachment.texture = step.stencilAttachment.texture = depth;
		for (MTLRenderPassAttachmentDescriptor *a in @[step.colorAttachments[0], step.depthAttachment, step.stencilAttachment])
		{
			a.loadAction = MTLLoadActionLoad;
			a.storeAction = MTLStoreActionStore;
		}
		id<MTLCommandQueue> queue = [chip newCommandQueue], other = [chip newCommandQueue];
		id<MTLFence> fence = [chip newFence];
		id<MTLBuffer> scratch = [chip newBufferWithLength:16384 * sizeof(float) options:MTLResourceStorageModePrivate];
		NSMutableArray<NSMutableArray<NSNumber *> *> *times = [NSMutableArray array];
		for (int c = 0; c < Cases; c++) [times addObject:[NSMutableArray array]];

		for (int round = -1; round < Rounds; round++) // the first one only warms up
			for (int turn = 0; turn < Cases; turn++)
				@autoreleasepool
				{
					const int c = (turn + round + Cases) % Cases;
					// Three short pieces of other work are always waiting, so the chip never runs dry
					__block atomic_bool stop = false;
					dispatch_group_t busy = dispatch_group_create();
					if (c == 3)
					{
						dispatch_group_async(busy, dispatch_get_global_queue(QOS_CLASS_USER_INITIATED, 0), ^{
							dispatch_semaphore_t room = dispatch_semaphore_create(3);
							id<MTLCommandBuffer> last = nil;
							while (!atomic_load(&stop))
								@autoreleasepool
								{
									dispatch_semaphore_wait(room, DISPATCH_TIME_FOREVER);
									last = [other commandBuffer];
									id<MTLComputeCommandEncoder> e = [last computeCommandEncoder];
									[e setComputePipelineState:loading];
									[e setBuffer:scratch offset:0 atIndex:0];
									[e dispatchThreads:MTLSizeMake(16384, 1, 1) threadsPerThreadgroup:MTLSizeMake(64, 1, 1)];
									[e endEncoding];
									[last addCompletedHandler:^(id<MTLCommandBuffer> done) { dispatch_semaphore_signal(room); }];
									[last commit];
								}
							[last waitUntilCompleted];
							for (int i = 0; i < 3; i++) dispatch_semaphore_wait(room, DISPATCH_TIME_FOREVER);
							for (int i = 0; i < 3; i++) dispatch_semaphore_signal(room);
						});
						[NSThread sleepForTimeInterval:.05];
					}
					id<MTLCommandBuffer> frame = [queue commandBuffer];
					for (int i = 0; i < Steps; i++)
					{
						id<MTLRenderCommandEncoder> e = [frame renderCommandEncoderWithDescriptor:step];
						if (c > 0 && i > 0) [e waitForFence:fence beforeStages:c == 1 ? MTLRenderStageFragment : MTLRenderStageVertex];
						[e setRenderPipelineState:drawing];
						[e setScissorRect:(MTLScissorRect){400, 200, 200, 200}];
						[e drawPrimitives:MTLPrimitiveTypeTriangle vertexStart:0 vertexCount:3];
						if (c > 0) [e updateFence:fence afterStages:MTLRenderStageFragment];
						[e endEncoding];
					}
					[frame commit];
					[frame waitUntilCompleted];
					atomic_store(&stop, true);
					dispatch_group_wait(busy, DISPATCH_TIME_FOREVER);
					if (frame.status != MTLCommandBufferStatusCompleted) return Fail(@"The chip gave up", frame.error);
					if (round >= 0) [times[c] addObject:@((frame.GPUEndTime - frame.GPUStartTime) * 1000)];
				}

		NSProcessInfo *mac = NSProcessInfo.processInfo;
		printf("%s, macOS %s, running for %.1f days, %d drawing steps\n", chip.name.UTF8String, mac.operatingSystemVersionString.UTF8String, mac.systemUptime / 86400, Steps);
		for (int c = 0; c < Cases; c++)
		{
			NSArray<NSNumber *> *sorted = [times[c] sortedArrayUsingSelector:@selector(compare:)];
			const double middle = sorted[Rounds / 2].doubleValue;
			printf("%-26s %7.2f ms, %.3f ms a step (%.2f to %.2f)\n", Names[c].UTF8String, middle, middle / Steps, sorted.firstObject.doubleValue, sorted.lastObject.doubleValue);
		}
	}
	return 0;
}
