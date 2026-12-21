import cv2,numpy as np
S=5440/1800
L=lambda n:cv2.imread(n).astype(np.float32)+1
def fyllkvot(T,K,m):
    """mjuk ljuskvot T/K, hamtad fran vaggen runt om (utanfor m)"""
    q=4; f=lambda x:cv2.resize(x,(x.shape[1]//q,x.shape[0]//q),interpolation=cv2.INTER_AREA)
    r=f(T)/f(K); ok=(f(m)<.01).astype(np.float32); t=np.zeros_like(r); v=np.zeros_like(ok)
    for sg in (12,40,120):
        g=lambda x:cv2.GaussianBlur(x,(0,0),sg,borderType=cv2.BORDER_REPLICATE)
        c=g(ok); e=g(r*ok[...,None])/(c[...,None]+1e-4); w=(1-v)*np.clip(c*4,0,1); t+=e*w[...,None]; v+=w
    return cv2.resize(t/(v[...,None]+1e-4),(T.shape[1],T.shape[0]),interpolation=cv2.INTER_LINEAR)
def rm(h,w,x0,y0,x1,y1,f):
    m=np.zeros((h,w),np.float32); m[int(y0):int(y1),int(x0):int(x1)]=1; return cv2.GaussianBlur(m,(0,0),f)
def klipp(I,b): x0,y0,x1,y1=[int(v*S) for v in b]; return I[y0:y1,x0:x1]
db=(715,130,1275,500); pb=(150,560,670,980)      # utsnitt dator / telefon i 1800-skala
K0,PK=klipp(L("K0.png"),db),klipp(L("PK0.png"),pb)
kd=S*365/435; h,w=PK.shape[:2]; H,W=K0.shape[:2]
md=rm(H,W,(757-db[0])*S,(168-db[1])*S,(1237-db[0])*S,(466-db[1])*S,4)
mp=rm(h,w,(207-pb[0])*S,(628-pb[1])*S,(612-pb[0])*S,(918-pb[1])*S,8)
sk=365/435; cx,cy=(416-pb[0])*S,(772-pb[1])*S; dx,dy=(1007.5-db[0])*S,(317-db[1])*S
Mx=np.float32([[sk,0,cx-dx*sk],[0,sk,cy-dy*sk]])
for d,p,ut in (("A2.png","P2.png","P2t.png"),("KV2.png","PKV.png","PKVt.png")):
    T=klipp(L(d),db); fak=T/(K0*fyllkvot(T,K0,md)); fak=1+(fak-1)*md[...,None]
    P=cv2.imread(p); R=klipp(P.astype(np.float32)+1,pb)
    vagg=PK*fyllkvot(R,PK,mp)
    small=cv2.GaussianBlur(fak,(0,0),.5)
    F=cv2.warpAffine(small,Mx,(w,h),flags=cv2.INTER_AREA if False else cv2.INTER_LINEAR,borderValue=(1,1,1))
    ny=(R*(1-mp[...,None])+vagg*mp[...,None])*F
    x0,y0=int(pb[0]*S),int(pb[1]*S); P[y0:y0+h,x0:x0+w]=np.clip(ny-1+.5,0,255).astype(np.uint8)
    cv2.imwrite(ut,P,[1,1])
a,b=L("KV2.png"),L("PKVt.png"); print("vagg kvall dator",a[300:1500,900:1800].mean((0,1)).round(),"telefon",b[1500:2600,60:500].mean((0,1)).round())
