// How the plain is painted: sand close by, patches that keep it from looking the same everywhere further out, and the streets.
import { STREET_NEAR, STREET_WIDE } from '@stage/core';

// How much road, and how worn, at a spot in metres
export const ROAD_GLSL = `uniform sampler2D roadN,roadW;uniform vec2 roadMid;
vec2 roadAt(vec2 p){vec2 a=p/${STREET_NEAR.size.toFixed(1)}+.5,b=(p-roadMid)/${STREET_WIDE.size.toFixed(1)}+.5;float k=smoothstep(.5,.46,max(abs(a.x-.5),abs(a.y-.5))),e=smoothstep(.5,.47,max(abs(b.x-.5),abs(b.y-.5)));return mix(vec2(texture2D(roadW,b).r*e,0.),texture2D(roadN,a).rg,k);}
`;
export const NO_ROAD_GLSL = 'vec2 roadAt(vec2 p){return vec2(0.);}\n';
export const GROUND_HEAD = 'uniform sampler2D noiseT;\n';
/** Takes the place of three.js' <map_fragment>. gd is 0 close by and 1 further out, way says how much of this spot is road. */
export const GROUND_PAINT = `float gd=smoothstep(7.,34.,length(vViewPosition)),g1=texture2D(noiseT,vW.xz*.0062).r,g2=texture2D(noiseT,vW.xz*.037+.3).r,g3=texture2D(noiseT,vW.xz*.31).r;
      vec3 gc=mix(texture2D(map,vMapUv).rgb,vec3(.262,.182,.122),gd),dust=vec3(1.35,1.17,.95);diffuseColor.rgb*=gc*mix(vec3(.62,.6,.6),dust,smoothstep(.3,.72,mix(g1*.6+g2*.4,texture2D(noiseT,mat2(.8,.6,-.6,.8)*vW.xz*.0008+.17).r*.4+texture2D(noiseT,mat2(.39,.92,-.92,.39)*vW.xz*.0027).r*.35+g1*.25,smoothstep(150.,600.,length(vViewPosition)))))*(.8+.4*g3);diffuseColor.rgb*=1.-.22*smoothstep(300.,900.,length(vViewPosition));
      vec2 rd=roadAt(vW.xz+vec2(g2,g3)*1.6-.8);float close=1.-smoothstep(25.,90.,length(vViewPosition)),way=smoothstep(.2,.75,rd.x+(g3-.5)*.5*close);
      diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.455,.315,.205),gc*1.7,.35*(1.-gd))*(.84+.32*g3)*(1.-.2*smoothstep(.25,.75,rd.y+(g3-.5)*.4)*close),way*mix(.8,1.,smoothstep(300.,900.,length(vViewPosition))));`;
/** After three.js has worked out the bumps: none further out, and few on a road. */
export const GROUND_FLAT = 'normal=normalize(mix(normal,nonPerturbedNormal,max(gd,way*.6)));';
