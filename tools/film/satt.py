"""satt.py <D|M> <steg 1-5>: lägger klippets rörelse över de låsta stillbilderna -> s_<fmt><steg>.mp4 (120 rutor)"""
import subprocess,sys,os
if os.environ.get("CVC"): sys.path.insert(0,os.environ["CVC"])   # mappen med opencv-contrib-python-headless (DeepFlow)
import cv2,numpy as np
cv2.setNumThreads(1)
F,k=sys.argv[1],int(sys.argv[2]); W,H=(3840,2160) if F=="D" else (1620,2880); w,h=(1920,1080) if F=="D" else (1080,1920)
prov=[int(a) for a in sys.argv[3].split(",")] if len(sys.argv)>3 else None
IN={"D":{1:8,2:11,3:4,4:3},"M":{1:8,2:7,3:3,4:3}}   # första rutan i klippet (0-baserat); 60 steg framåt -> 120 rutor
SPANN={("D",2):(4,68),("M",2):(2,68)}   # mattan får mer av klippet: rullen kommer in från kanten och sista hörnet hinner lägga sig
N=120
las=lambda n: cv2.imread(n).astype(np.float32)
ner=lambda i: cv2.resize(i,(w,h),interpolation=cv2.INTER_AREA)
sm=lambda x: np.clip(x,0,1)**2*(3-2*np.clip(x,0,1))
def ut():
    if prov: return None
    return subprocess.Popen(["ffmpeg","-v","error","-y","-f","rawvideo","-pix_fmt","bgr24","-s",f"{W}x{H}","-r","48","-i","-","-vf","scale=out_color_matrix=bt709:out_range=tv","-c:v","libx264","-preset","veryfast","-crf","7","-g","24","-pix_fmt","yuv420p","-colorspace","bt709","-color_primaries","bt709","-color_trc","bt709","-color_range","tv","-threads","2",f"s_{F}{k}.mp4"],stdin=subprocess.PIPE)
P=ut()
def skriv(i,r):
    r=np.clip(r+.5,0,255).astype(np.uint8)
    if prov: cv2.imwrite(f"prov_{F}{k}_{i:03d}.png",r)
    else: P.stdin.write(r.tobytes())
if k<5:
    S0=las(f"{F}1s.png" if k==1 else f"{F}{k}.png"); S1=las(f"{F}{k+1}.png"); s0,s1=ner(S0),ner(S1)
    a0=IN[F][k]; kf=lambda i: cv2.imread(f"k_{F.lower()}{k}/{min(73,i+1):03d}.png")
    f0=kf(0).astype(np.float32); f1=kf(72).astype(np.float32)
    lag=lambda x: cv2.resize(cv2.GaussianBlur(cv2.resize(np.clip(x,-10,10),(w//8,h//8),interpolation=cv2.INTER_AREA),(0,0),5),(w,h))
    K0,K1=lag(s0-f0),lag(s1-f1)
    gx,gy=np.meshgrid(np.arange(w,dtype=np.float32),np.arange(h,dtype=np.float32))
    g=lambda i: cv2.cvtColor(i,cv2.COLOR_BGR2GRAY)
    deep=cv2.optflow.createOptFlow_DeepFlow(); halv=lambda x: cv2.resize(x,(w//2,h//2),interpolation=cv2.INTER_AREA)
    def mitt(a,b,f):   # mellanruta med DeepFlow; där gissningarna är för oense (något landar) visas klippets närmaste riktiga ruta
        A,B=halv(g(a)),halv(g(b)); ab=cv2.resize(deep.calc(A,B,None),(w,h))*2; ba=cv2.resize(deep.calc(B,A,None),(w,h))*2
        va=lambda im,fl,q: cv2.remap(im,gx-q*fl[...,0],gy-q*fl[...,1],cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE)
        ma=va(a,ab,f).astype(np.float32); mb=va(b,ba,1-f).astype(np.float32)
        if (cv2.blur(np.abs(ma-mb),(5,5)).max(2)>30).sum()>9000: return (a if f<=.5 else b).astype(np.float32)
        return ma*(1-f)+mb*f
    # datorns steg 4: pläden (ruta 5) och kuddarna (ruta 18) dyker upp mitt i luften i klippet; här glider de in uppifrån
    SPEC=F=="D" and k==4; IA,IB=24,None; FART=.5
    def saks(n,xr):
        im=kf(n); d=np.abs(im.astype(np.float32)-f0).max(2); d[xr[2]:]=0; d[:,:xr[0]]=0; d[:,xr[1]:]=0; m=(cv2.GaussianBlur(d,(0,0),.8)>13).astype(np.uint8)
        m=cv2.morphologyEx(m,cv2.MORPH_CLOSE,np.ones((5,5),np.uint8)); cs,_=cv2.findContours(m,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE); u=np.zeros_like(m)
        for c_ in cs:
            if cv2.contourArea(c_)>4000: cv2.drawContours(u,[c_],-1,1,-1)
        u=cv2.GaussianBlur(cv2.erode(u,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(5,5))).astype(np.float32),(0,0),.8)[...,None]; ys=np.where(u.max((1,2))>.05)[0]
        sk=np.clip(cv2.GaussianBlur(im.astype(np.float32)-f0,(0,0),4),-34,0); tak=np.zeros((h,w),np.float32); tak[xr[3]:xr[4],xr[0]-50:xr[1]+20]=1; tak=cv2.GaussianBlur(tak,(0,0),14)[...,None]; ihop=cv2.blur(np.repeat(u,3,2),(3,3))
        return im.astype(np.float32),u,int(ys.max())+8,sk*tak
    if SPEC:
        TH=saks(5,(480,1100,520,130,480)); KU=saks(18,(1108,1450,540,190,500)); IB=IA+13/FART; KD=cv2.dilate(KU[1],np.ones((13,13)))[...,None]; UT=lambda n: (kf(n)*(1-KD)+f0*KD).astype(np.uint8)
    def in_(c,o,tau,v0,T0=22):
        if tau<=0 or tau>=T0: return c if tau>0 else c*(1-o[1])+o[0]*o[1]
        a_=(o[2]-v0*T0)/T0**2; M_=np.float32([[1,0,0],[0,1,-(v0*tau+a_*tau*tau)]])
        im=cv2.warpAffine(o[0],M_,(w,h),flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE); al=cv2.warpAffine(o[1],M_,(w,h))[...,None]; sk=cv2.warpAffine(o[3],M_,(w,h)); return c*(1-al)+im*al
    def kpos(p):
        p=min(72,p); n=int(p+1e-6); f=p-n
        if SPEC and p<18-1e-6: return mitt(UT(n),UT(n+1),f) if f>=.03 and n<17 else UT(n).astype(np.float32)*(1-f)+UT(n+1).astype(np.float32)*f
        if f<.03: return kf(n).astype(np.float32)
        return mitt(kf(n),kf(n+1),f)
    # steg 4: klippets svaga ljusskiftningar på vägg och tak ovanför soffan räknas bort, så att bara sakerna syns
    TAKY=480 if F=="D" else 960; fall=sm((TAKY-gy)/90)[...,None]
    def jamna(c):
        d=c-f0; v=cv2.blur(np.abs(d),(5,5)).max(2); m=1-cv2.blur(cv2.dilate(sm((v-24)/8).astype(np.float32),np.ones((19,19))),(9,9)); li=lambda x: cv2.resize(x,(w//6,h//6),interpolation=cv2.INTER_AREA)
        m6=li(m); D6=cv2.GaussianBlur(li(d*m[...,None]),(0,0),4); M6=cv2.GaussianBlur(m6,(0,0),4)
        return c-cv2.resize(D6/np.maximum(M6,.02)[...,None]*np.clip(M6*4,0,1)[...,None],(w,h))*fall
    ruta={}
    def klipp(i):
        i=min(N-1,max(0,i))
        if i not in ruta:
            if len(ruta)>8: ruta.pop(min(ruta))
            if (F,k) in SPANN: c=kpos(SPANN[F,k][0]+i*SPANN[F,k][1]/(N-1))
            elif not SPEC: c=kpos(a0+i/2)
            else:
                c=in_(f0.copy(),TH,IA-i,5.0) if i<IA else kpos(5+(i-IA)*FART)
                if i<IB: c=in_(c,KU,IB-i,4.5)
            if k==4: c=jamna(c)
            ruta[i]=c
        return ruta[i]
    def lika(c,r):   # 1 där rutan ser ut som r
        d=np.abs(c-r).max(2); d=cv2.blur(d,(7,7)); d=np.maximum(d,cv2.dilate(d,np.ones((9,9)))*.8); return 1-sm((d-3.2)/5.5)
    hist={}
    def vikt(j):
        if j not in hist:
            if len(hist)>8: hist.pop(min(hist))
            c=klipp(j); hist[j]=(lika(c,f0),lika(c,f1))
        return hist[j]
    for i in (prov or range(N)):
        T=i/(N-1); t=sm(T); c=klipp(i); ws=[(j,g_) for j,g_ in ((i-2,.12),(i-1,.23),(i,.3),(i+1,.23),(i+2,.12))]
        l0=np.minimum(vikt(i)[0],sum(vikt(j)[0]*g_ for j,g_ in ws)); l1=np.minimum(vikt(i)[1],sum(vikt(j)[1]*g_ for j,g_ in ws))
        l0=np.maximum(l0,1-i/5) if i<5 else l0
        if i>N-7: l1=np.maximum(l1,1-(N-1-i)/6)
        wc=(1-l0)*(1-l1)
        # det som liknar båda: glid från start till slut över hela steget
        wa=l0*(1-l1)+l0*l1*(1-t); wa=np.where(i<5,np.maximum(wa,(1-i/5)),wa); wb=np.clip(1-wa-wc,0,1); wc=1-wa-wb
        st=lambda x: cv2.resize(x,(W,H),interpolation=cv2.INTER_LINEAR)[...,None]
        r=S0*st(wa)+S1*st(wb)
        if wc.max()>.01:
            ys,xs=np.where(wc>.004); y0,y1,x0,x1=max(0,ys.min()-6),min(h,ys.max()+7),max(0,xs.min()-6),min(w,xs.max()+7); y0,x0=y0//2*2,x0//2*2; y1,x1=min(h,(y1+1)//2*2),min(w,(x1+1)//2*2); sx,sy=W/w,H/h   # jämna tal: annars hamnar utsnittet en halv bildpunkt fel i telefonens skala 1,5
            Y0,Y1,X0,X1=[int(round(v)) for v in (y0*sy,y1*sy,x0*sx,x1*sx)]
            cc=c+K0*(1-T)+K1*T; cu=cv2.resize(cc[y0:y1,x0:x1],(X1-X0,Y1-Y0),interpolation=cv2.INTER_CUBIC)
            if F=="D": cu=cu+.55*(cu-cv2.GaussianBlur(cu,(0,0),2.0))
            r[Y0:Y1,X0:X1]+=(cv2.resize(wc[y0:y1,x0:x1],(X1-X0,Y1-Y0),interpolation=cv2.INTER_LINEAR)[...,None])*cu
        skriv(i,r)
else:
    A,B,C=las(f"{F}5.png"),las(f"{F}5t.png"),las(f"{F}6.png")
    LAD={"D":[(1684,384,2016,970),(2184,384,2520,970)],"M":[(0,0,0,0)]*2}[F]
    import json; LAD=json.load(open("ramar.json"))[F]
    lx,ly=(3070,960) if F=="D" else (1225,1680); y,x=np.mgrid[0:H:8,0:W:8].astype(np.float32); av=np.hypot(x-lx,y-ly); av/=av.max()
    diff=B-A
    for i in (prov or range(N)):
        r=A.copy()
        for n,(x0,y0,x1,y1) in enumerate(LAD):
            u=np.clip((i-(2+13*n))/44,0,1); u=1-(1-u)**3; hp=(y1+30); dy=-(1-u)*hp; pad=int(46*W/3840) if F=="D" else 34
            X0,Y0,X1,Y1=x0-pad,y0-pad,x1,y1+pad
            if u<=0: continue
            Mx=np.float32([[1,0,0],[0,1,dy%1]]); of=int(np.floor(dy))
            ram=cv2.warpAffine(B[y0:y1,x0:x1],Mx,(x1-x0,y1-y0+1),flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE); al=cv2.warpAffine(np.ones((y1-y0,x1-x0),np.float32),Mx,(x1-x0,y1-y0+1))[...,None]
            sk=diff[Y0:Y1,X0:X1].copy(); sk[y0-Y0:y1-Y0,x0-X0:x1-X0]=0; sk=np.minimum(sk,0) if u<1 else sk
            def lagg(dst,src,yy,xx,a=None):
                a0_=max(0,-yy); e=min(dst.shape[0]-yy,src.shape[0])
                if e<=a0_: return
                d=dst[yy+a0_:yy+e,xx:xx+src.shape[1]]
                if a is None: d+=src[a0_:e]
                else: d[:]=d*(1-a[a0_:e])+src[a0_:e]*a[a0_:e]
            lagg(r,sk,Y0+of,X0); lagg(r,ram,y0+of,x0,al)
        # allt annat som skiljer dagsbilderna åt (skugga, solstråle) glider in
        e=np.clip((i-46)/(N-1-46),0,1)
        if i>=60: r=B.copy()
        elif i>50: r+= (B-r)*((i-50)/10)
        if e>0:
            v=sm(np.clip(e*1.35-.35*av,0,1)); v=cv2.resize(v,(W,H),interpolation=cv2.INTER_LINEAR)[...,None]
            r=r*(1-v)+C*v; gu=np.sin(np.pi*v)*.035; r*=1+gu*np.float32([-1.1,.05,1.0])
        if i==N-1: r=C
        skriv(i,r)
if P: P.stdin.close(); P.wait()
print(F,k,"klar")
