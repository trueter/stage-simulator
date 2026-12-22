import math,os,sys,urllib.request,numpy as np
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
LAT,LON=-32.5135,19.95872
def tile(z,x,y):
    f=f'{z}_{x}_{y}.png'
    if not os.path.exists(f): open(f,'wb').write(urllib.request.urlopen(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png',timeout=30).read())
    a=np.asarray(Image.open(f).convert('RGB')).astype(float);return a[...,0]*256+a[...,1]+a[...,2]/256-32768
def pix(lat,lon,z):
    n=256*2**z;return (lon+180)/360*n,(1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*n
def grid(z,r):
    cx,cy=pix(LAT,LON,z);X=int(cx//256);Y=int(cy//256);xs=range(X-r,X+r+1);ys=range(Y-r,Y+r+1)
    with ThreadPoolExecutor(12) as e: t=list(e.map(lambda q:tile(z,q[1],q[0]),[(y,x) for y in ys for x in xs]))
    n=len(xs);return np.block([[t[i*n+j] for j in range(n)] for i in range(n)]),(X-r)*256,(Y-r)*256
near=grid(12,2);far=grid(10,4)
def h(d,az):
    a=np.radians(az);dlat=d*np.cos(a)/111000;dlon=d*np.sin(a)/(111320*math.cos(math.radians(LAT)));la=LAT+dlat;lo=LON+dlon
    out=np.zeros_like(d)
    for (g,ox,oy),z,m in ((near,12,d<15000),(far,10,d>=15000)):
        n=256*2**z;x=(lo+180)/360*n-ox;y=(1-np.arcsinh(np.tan(np.radians(la)))/np.pi)/2*n-oy
        i=np.clip(y.astype(int),0,g.shape[0]-1);j=np.clip(x.astype(int),0,g.shape[1]-1);out[m]=g[i,j][m]
    return out
d=np.concatenate([np.arange(1500,15000,25),np.arange(15000,110000,80)]).astype(float)
h0=float(np.median([h(np.array([60.,120.]),a) for a in range(0,360,20)]));print("height",h0)
res=[]
for az in np.arange(0,360,.25):
    e=np.degrees(np.arctan2(h(d,az)-h0-1.7-d*d*.87/2/6371000,d));k=int(e.argmax());res.append((az,e[k],d[k]/1000))
R=np.array(res);np.save('hor.npy',R)
for a in range(0,360,5):
    r=R[int(a*4)];print(a,round(r[1],2),round(r[2],1),end=' | ')
