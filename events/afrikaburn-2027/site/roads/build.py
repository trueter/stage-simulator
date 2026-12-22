import numpy as np,json,math
T='''
R 12 ring|430,440 465,412 500,386 525,376 560,365 600,357 650,355 700,353 750,355 780,359 810,373 835,395 855,425 870,465 878,500 883,540 884,590 880,640 870,680 848,730 820,775 795,805 760,830 735,840 690,850 645,848 600,837 560,817 530,798 500,765 455,715 430,690 418,670 408,640 398,600 394,560 393,520 398,490 410,460 430,440
S 8|368,395 358,415 350,450 335,480 328,510 325,545 328,575 340,610 352,650 365,690 385,722 408,740 416,762 430,790 455,815 490,840 515,855 550,875 590,890 640,900 700,902 740,902 780,893 820,870 850,840 880,805 905,765 922,730 935,690 940,640 943,590 942,540 938,490 930,450 917,424 900,412 880,418
S 9|100,230 88,270 75,310 68,350 70,382 78,400 95,420 118,442 150,480 170,510 195,535 225,560 262,592 262,612 266,635 280,665 295,690 315,715 335,738 360,765 400,795 440,830 475,865 500,888 540,915 580,940 602,955 640,990 665,1020 690,1048 720,1075 745,1100 780,1130 815,1157 850,1185 885,1198 925,1212
S 9|37,150 62,170 100,215 130,258 170,300 200,322 250,345 310,370 350,390 385,402 412,418 430,440
S 5|37,150 38,200 48,225
S 6|145,275 110,335 80,375
S 6|180,312 150,360 125,405 118,442
S 6|220,330 202,370 188,420 175,465 170,510
S 6|236,428 230,455 218,492 208,533
S 6|262,592 272,550 275,500 282,460 283,436
S 5|140,395 200,410 240,423 283,430
S 5|290,408 330,395 350,390
S 5|327,428 326,436 320,444 313,449 305,450 296,449 289,444 284,436 283,428 284,420 289,412 296,407 305,406 313,407 320,412 326,420 327,428
S 6|205,535 270,535
S 6|325,545 393,545
S 6|262,592 300,612 345,638
S 7|385,722 335,738
S 7|418,670 400,705 385,722
S 9 entry|-900,560 -400,628 0,692 125,710 200,725 280,741 335,740
T 4|300,742 293,775 310,800 350,835 400,865 450,900 520,960
S 6|530,798 522,835 512,855
S 7|602,955 620,947 660,948 740,948 790,940 830,920 860,895 878,878
S 10|735,840 738,870 740,902 740,948 742,990 748,1010 765,1045 800,1095 830,1130 880,1185 925,1212
S 6|640,988 680,995 742,995 800,985 846,968
S 6|690,1046 740,1045 800,1030 846,1018
S 6|745,1097 800,1092 847,1075
S 6|780,1130 815,1125 855,1122
S 8|866,893 850,908 847,960 846,1020 848,1080 855,1120 880,1160 905,1190 925,1212
S 6|812,792 835,815 848,838
S 5|852,842 870,868 878,880
T 5|725,812 710,745 695,660 680,600 665,540 655,500 645,450 632,400 622,357 621,300 620,240 622,200 612,170 595,155 560,137 530,118 490,80 435,0 380,-90 300,-220
T 4|865,410 850,375 815,310 770,220 740,165 700,100 660,20 600,-90
'''.strip().split('\n')
L=[]
for l in T:
    h,p=l.split('|');h=h.split();L.append((h[0],float(h[1]),np.array([[float(v) for v in q.split(',')] for q in p.split()])))
ring=L[0][2];ang=np.arange(0,1,.001) # even samples along the traced ring
s=np.r_[0,np.cumsum(np.hypot(*np.diff(ring,axis=0).T))];q=np.stack([np.interp(ang*s[-1],s,ring[:,i]) for i in(0,1)],1)
A=np.c_[2*q,np.ones(len(q))];c=np.linalg.lstsq(A,(q**2).sum(1),rcond=None)[0];r0=math.sqrt(c[2]+c[0]**2+c[1]**2);print('ring centre',c[:2],'radius px',r0,'worst',np.abs(np.hypot(*(q-c[:2]).T)-r0).max())
C=np.array([-200.5,-344.]);R=403.8; # ring centre (metres from Torsten's pin) and radius: measured on a street map since dropped, so size and direction of the streets rest on it
k=R/r0;OFF=np.array([-4.,33.]) # stage, metres east and north of Torsten's pin
tip=np.array([430,440])-c[:2];a=math.atan2(-C[1],-C[0])-math.atan2(-tip[1],tip[0]);print('m per px',k,'photo up = compass',round((90-math.degrees(a+math.pi/2))%360,1))
ca,sa=math.cos(a),math.sin(a)
def W(P):
    d=(P-c[:2])*k;x,y=d[:,0],-d[:,1];return np.stack([ca*x-sa*y+C[0],sa*x+ca*y+C[1]],1)-OFF
def near(P,q):
    a,b=P[:-1],P[1:];d=b-a;u=np.clip(((q-a)*d).sum(1)/np.maximum((d*d).sum(1),1e-9),0,1);return np.hypot(*(a+u[:,None]*d-q).T).min()
box=[np.array([e,n]) for n in np.linspace(-9,9,7) for e in np.linspace(-13,12,9)]
worm=[('home',(-5,21)),('start',(-13,39)),('end',(-13,18)),('out',(-34,46)),('far a',(-92,-90)),('far b',(-112,-26))]
raw=[(t,w,W(P)+OFF) for t,w,P in L]
def inside(p,Q):
    x,y=Q.T;X,Y=np.roll(x,-1),np.roll(y,-1);k=((y>p[1])!=(Y>p[1]))
    with np.errstate(all='ignore'): return bool((k&(p[0]<(X-x)*(p[1]-y)/(Y-y)+x)).sum()%2)
block=W(np.array([[368,395],[412,418],[430,440],[410,460],[398,490],[393,520],[393,545],[325,545],[328,510],[350,450]],float))+OFF
def place(raw,ok):
    best=[]
    for e in range(-120,121,3):
        for n in range(-90,121,3):
            o=np.array([e,n],float)
            if not ok(o):continue
            D=[(w,P-o) for t,w,P in raw if near(P,o)<160]
            g=min(near(P,b)-w/2 for w,P in D for b in box)
            if g<4:continue
            ws=[min(near(P,np.array(q))-w/2 for w,P in D) for m,q in worm]
            best.append((round(min(g,9)+min(min(ws[:4]),5)-.12*math.hypot(e,n),2),e,n,round(float(g),1),[round(float(x),1) for x in ws]))
    best.sort(reverse=True);print(*best[:4],sep='\n');return np.array(best[0][1:3],float)
PO=np.array([15.,66.]) # was found by place(raw,lambda o:inside(o,block)), kept so the camp stays put
photo=[(t,w,P-PO) for t,w,P in raw]
print('shift from pin',np.hypot(*PO))
out={}
for n,S in(('photo',photo),):
    g=min(near(P,b)-w/2 for t,w,P in S for b in box);print(n,len(S),'lines, stage clear by',round(g,1),{m:round(min(near(P,np.array(q))-w/2 for t,w,P in S),1) for m,q in worm})
    out[n]=[[w]+[int(round(v)) for e,no in P for v in (no,e)] for t,w,P in S] # north, east
json.dump(out,open('roads.json','w'))
open('../roads-data.ts','w').write('// Roads round the stage, in metres from it: width, then north and east of every point.\n// PHOTO is traced from an aerial photo that was straightened by computer.\nexport const PHOTO: number[][] = '+json.dumps(out['photo'],separators=(',',':')).replace('.0,',',')+';\n')
from PIL import Image,ImageDraw
im=Image.open('rect.jpg').copy();d=ImageDraw.Draw(im)
for t,w,P in L:d.line([tuple(p) for p in P],fill=(255,0,255) if t!='T' else (0,255,255),width=2)
im.save('trace.jpg')

p=PO-C;ca2,sa2=math.cos(-a),math.sin(-a);x,y=(ca2*p[0]-sa2*p[1])/k,(sa2*p[0]+ca2*p[1])/k;px=(c[0]+x,c[1]-y);print('camp in rect.jpg',px)
d.ellipse([px[0]-7,px[1]-7,px[0]+7,px[1]+7],fill=(255,160,0));im.crop((230,300,630,700)).resize((1000,1000)).save('camp.jpg')
V=Image.new('RGB',(700,700),'white');v=ImageDraw.Draw(V)
for i,(S,l) in enumerate(((photo,170),)):
    f=350/l;m=lambda P:[(i*700+350+x*f,350-y*f) for x,y in P]
    for t,w,P in S:v.line(m(P),fill=(180,140,90),width=max(1,round(w*f)))
    v.line(m([(-12,-12),(11,-12),(11,12),(-12,12),(-12,-12)]),fill='red',width=2);v.line(m([(-5,21),(-13,39),(-34,46)]),fill='blue',width=2)
V.save('v.jpg')
