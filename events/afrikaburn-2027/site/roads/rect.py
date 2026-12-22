import numpy as np,json,math
from scipy.optimize import least_squares
R=np.array([(253,410),(226.7,430),(218.3,450),(226.7,473),(255,500),(301.7,516.7),(333,530),(366.7,536.7),(433,538),(466.7,536),(500,526.7),(530,508),(550,483),(560,460),(555,440),(540,420),(520,407),(476.7,396.7),(430,391.7),(373,391.7),(333,395),(293,400)],float)
W,H=736,920
def ray(p,f,pitch,roll):
    x=(p[:,0]-W/2);y=(p[:,1]-H/2);c,s=np.cos(roll),np.sin(roll);x,y=x*c+y*s,-x*s+y*c
    # camera pitched down by pitch; ground depth
    d=f*np.cos(pitch)-y*np.sin(pitch);h=f*np.sin(pitch)+y*np.cos(pitch);return np.stack([x/h,d/h],1) # units of camera height: right, forward
def horizon(f,p):return H/2-f*np.tan(p)
def res(q,hz):
    f,p,r,cx,cy,rad=q;f*=1000;g=ray(R,f,p,r);return np.r_[(np.hypot(g[:,0]-cx,g[:,1]-cy)-rad)/rad*20,(horizon(f,p)-hz)/10]
for hz in(-20,0,15,30):
    b=min((least_squares(res,[f0,.35,0,0,2.3,.8],args=(hz,),bounds=([.3,.1,-.09,-5,.3,.1],[6,1.2,.09,5,12,6])) for f0 in(.6,1,1.6,2.5)),key=lambda s:s.cost);print(hz,b.x.round(3),round(b.cost,3),'rms rel',round(float(np.sqrt(np.mean(b.fun[:-1]**2))/20),3),'fov v',round(2*math.degrees(math.atan(H/2/b.x[0]/1000)),1))
if __name__=='__main__':
    q=least_squares(res,[1,.35,0,0,2.3,.8],args=(15,),bounds=([.3,.1,-.09,-5,.3,.1],[6,1.2,.09,5,12,6])).x;json.dump(q.tolist(),open('cam.json','w'))
    from PIL import Image
    f,p,r,cx,cy,rad=q;f*=1000;N=1300;k=rad/250 # 330 px radius
    yy,xx=np.mgrid[0:N,0:N];gx=cx+(xx-N*.5)*k;gy=cy-(yy-N*.45)*k
    # ground -> image
    den=gy*np.cos(p)+np.sin(p);X=gx/den*f*1.0;Y=(np.cos(p)-gy*np.sin(p))/den*f
    c,s=np.cos(r),np.sin(r);u=X*c-Y*s+W/2;v=X*s+Y*c+H/2
    from scipy.ndimage import map_coordinates
    a=np.asarray(Image.open('src.jpg')).astype(float);o=np.stack([map_coordinates(a[...,i],[v,u],order=1,cval=0) for i in range(3)],-1);Image.fromarray(o.clip(0,255).astype('uint8')).save('rect.jpg',quality=92)
