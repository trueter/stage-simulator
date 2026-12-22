import * as T from 'three';import fs from 'fs';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {build,DEFAULTS,PAINT,csv,svg,surfacesObj,atlasSvg,layout} from './stage.js';
globalThis.FileReader=class{readAsArrayBuffer(b){b.arrayBuffer().then(r=>{this.result=r;this.onloadend?.()})}};
const st=build(T,DEFAULTS),O=process.argv[2];fs.mkdirSync(O,{recursive:true});
const g=new T.Group(),mats={};g.name='stage';const groups={};
const mat=(n,c,e)=>mats[n]??=new T.MeshStandardMaterial({name:n,color:c,side:T.DoubleSide,...(e?{emissive:c,emissiveIntensity:1}:{})});
const into=(grp,o)=>{if(!groups[grp]){groups[grp]=new T.Group();groups[grp].name=grp;g.add(groups[grp])}groups[grp].add(o)};
for(const m of st.meshes){const o=new T.Mesh(m.geo,mat(m.mat,PAINT[m.mat]??0xe8d0e8));o.name=m.name;into(m.group,o)}
for(const f of st.fixtures){const paths=f.paths??(f.kind==='line'?[f.closed?[...f.pts,f.pts[0]]:f.pts]:[]);paths.forEach((q,i)=>{const p=new T.CurvePath();for(let i=1;i<q.length;i++)p.add(new T.LineCurve3(q[i-1],q[i]));const o=new T.Mesh(new T.TubeGeometry(p,Math.max(4,(q.length-1)*(f.corners||f.closed?6:1)),f.paths?.007:.018,6),mat('led_'+f.color.toString(16),f.color,1));o.name='led_'+f.id+(paths.length>1?'_'+(i+1):'');into(f.group,o)})}
const buf=await new GLTFExporter().parseAsync(g,{binary:true});fs.writeFileSync(O+'/stage.glb',Buffer.from(buf));
fs.writeFileSync(O+'/mapping-surfaces.obj',surfacesObj(st));fs.writeFileSync(O+'/mapping-texture-guide.svg',atlasSvg());fs.writeFileSync(O+'/light-lines.svg',svg(st));fs.writeFileSync(O+'/light-list.csv',csv(st));fs.writeFileSync(O+'/pixel-positions.json',layout(st));
