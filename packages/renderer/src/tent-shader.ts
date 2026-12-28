// The video on the inner side of the tent. tools/unreal/StageSimulator/tent.ts turns this into a material for the Unreal app, so it has only what both know: no functions, no loops.

/** vW: a place in metres. uP: the three colours. uT: how far they have flowed. Leaves the light in c, before the paint of the cloth. */
export const TENT_VIDEO = `vec3 w=vW*.9,q=w*1.7;float s=w.z*.62-abs(w.x)*.34+w.y*.5+.5*sin(w.x*.6+uT*.4)+.35*sin(w.z*.9-uT*.3+w.x*.4),f=fract(s*.42+uT*.05)*3.;
vec3 c=f<1.?mix(uP[0],uP[1],smoothstep(.55,1.,f)):f<2.?mix(uP[1],uP[2],smoothstep(.55,1.,f-1.)):mix(uP[2],uP[0],smoothstep(.55,1.,f-2.));
c*=.72+.28*sin(s*21.+3.*sin(q.x+sin(q.y*1.7+1.3))*sin(q.y*1.1+sin(q.z*1.3))*sin(q.z+sin(q.x*1.9)));`

/** The colour of the cloth, and how much of the sun comes through it. */
export const TENT_PAINT = 0xd8bfa2, TENT_CLOTH = .16
