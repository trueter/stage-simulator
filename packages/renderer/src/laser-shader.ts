// The shaders of the laser in the dust. The Unreal app has them in Shaders/Laser.ush, and laser.test.ts there compares the two.

const NOISE = 'float n3(vec3 p){return .5+.5*sin(p.x*1.3+t*.5+sin(p.y*1.9-t*.3)*1.2+sin(p.z*1.1+t*.2)*1.5)*cos(p.z*.7-t*.35+p.y*1.1);}';
/** A beam is a flat strip that always turns towards the camera. position: x along it, y across. */
export const BEAM_VERT = `attribute vec3 end,col;uniform vec3 from;uniform vec2 res;varying vec3 c,w;varying float s,d;varying float ph;
    void main(){vec3 p=mix(from,end,position.x);d=distance(p,from);w=p;c=col;s=position.y;vec3 v=normalize(p-cameraPosition),b=normalize(end-from);vec3 side=normalize(cross(b,v)+1e-6);
    float dist=distance(p,cameraPosition);float wide=max(.016+.0012*d,dist*1.7/res.y);ph=pow(max(dot(-v,b),0.),3.);
    gl_Position=projectionMatrix*viewMatrix*vec4(p+side*wide*position.y*1.8,1.);}`;
export const BEAM_FRAG = `uniform float dust,t;varying vec3 c,w;varying float s,d,ph;${NOISE}
    void main(){float g=exp(-s*s*5.);float k=(.35+.65*n3(w*1.4))*(.8+1.6*ph)/(1.+d*.035)*smoothstep(0.,2.,d+.15);gl_FragColor=vec4((c+.12*g*g)*g*k*dust,1.);}`;
export const SHEET_VERT = 'attribute vec3 col;varying vec3 c,w;void main(){c=col;w=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}';
export const SHEET_FRAG = `uniform float dust,t;uniform vec3 from;varying vec3 c,w;${NOISE}
    void main(){float d=distance(w,from);vec3 v=normalize(w-cameraPosition);float ph=pow(max(dot(-v,normalize(w-from)),0.),2.);float a=n3(w*.9)*.6+n3(w*2.3+7.)*.4;a=smoothstep(.25,.85,a);gl_FragColor=vec4((c+.05)*a*dust*(.34+.4*ph)*min(1.,d*.8)/(1.+d*.08)*smoothstep(.3,5.,distance(w,cameraPosition)),1.);}`;
/** The spots where beams end: how large, in the size of three's points, and how bright from the middle to the edge. */
export const SPOT = { size: .16, stops: [[0, '#fff'], [.3, '#999'], [1, '#000']] as [number, string][] };
