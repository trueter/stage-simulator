import * as T from 'three';import {build,DEFAULTS} from './stage.js';import {flight,LONG} from './flight.js';
const st=build(T,DEFAULTS),ms=st.meshes.filter(m=>m.mat!=='floor'&&!/^rug|fringe/.test(m.name));for(const m of ms)m.geo.computeBoundingBox();
console.log('long',LONG);const tri=new T.Triangle(),q=new T.Vector3(),near={};let prev,pp,mx={v:0,w:0,acc:0,h:0},miny=9;
for(let s=0;s<=LONG;s+=.1){const f=flight(s),p=new T.Vector3(...f.p);miny=Math.min(miny,p.y);
 for(const m of ms){if(m.geo.boundingBox.distanceToPoint(p)>.7)continue;const a=m.geo.attributes.position,ix=m.geo.index,N=ix?ix.count:a.count;let d=9;for(let i=0;i<N;i+=3){const g=k=>ix?ix.getX(i+k):i+k;tri.a.fromBufferAttribute(a,g(0));tri.b.fromBufferAttribute(a,g(1));tri.c.fromBufferAttribute(a,g(2));tri.closestPointToPoint(p,q);d=Math.min(d,q.distanceTo(p))}if(d<.7&&d<(near[m.name]?.[0]??9))near[m.name]=[+d.toFixed(2),+s.toFixed(1),f.p.map(v=>+v.toFixed(1)).join()]}
 if(prev){const v=p.distanceTo(new T.Vector3(...prev.p))/.1,w=Math.hypot((f.a-prev.a)*Math.cos(f.e),f.e-prev.e)*573;if(v>mx.v)mx.v=v,mx.vs=s;if(w>mx.w)mx.w=w,mx.ws=s;if(f.hour<prev.hour)console.log('BACK',s)}prev=f}
console.log(mx,'miny',miny);console.log(near);for(let s=0;s<LONG;s+=4){const f=flight(s);process.stdout.write(`${s} ${f.hour.toFixed(2)} ${f.p.map(v=>v.toFixed(1))} ${(f.a*57.3).toFixed(0)}/${(f.e*57.3).toFixed(0)} ${f.program}\n`)}
