import cv2,numpy as np
S=5440/1800
B=cv2.imread("B2k.png").astype(np.float32); A=cv2.imread("A2k.png").astype(np.float32); K=cv2.imread("K0.png").astype(np.float32); V=cv2.imread("KV2k.png").astype(np.float32)
H,W=A.shape[:2]; s=4
def mask(polys,f):
    m=np.zeros((H//s,W//s),np.float32)
    for p in polys: cv2.fillPoly(m,[np.int32(np.array(p)*S/s)],1.0)
    m=cv2.GaussianBlur(m,(0,0),f*S/s); return m
M={}
M["gardin"]=mask([[(1575,-60),(1735,-60),(1722,40),(1700,300),(1700,640),(1720,850),(1555,850),(1572,520),(1578,300)]],5)
M["matta"]=mask([[(535,818),(1450,818),(1645,985),(1645,994),(385,994),(385,975)]],3)
M["lampa"]=mask([[(1560,-60),(1575,-60),(1572,520),(1598,480),(1602,560),(1572,640),(1555,850),(1375,850),(1380,600),(1345,575),(1335,505),(1180,505),(1240,460),(1240,170),(1400,-60)]],6)
M["textil"]=mask([[(600,560),(625,560),(720,545),(960,640),(960,826),(560,826),(600,760)],[(985,498),(1330,498),(1368,520),(1372,575),(1352,600),(1345,668),(985,668)]],5)
M["tavlor"]=mask([[(755,165),(1240,165),(1240,470),(755,470)]],4)
M["korg"]=mask([[(1505,642),(1717,642),(1724,760),(1738,892),(1498,892),(1498,760)]],4)
M["kvist"]=mask([[(1522,482),(1603,482),(1608,512),(1598,560),(1575,600),(1522,600)]],3)
D=cv2.resize(A-K,(W//s,H//s),interpolation=cv2.INTER_AREA)
low=np.abs(D).max(2)<12
M["lampad"]=np.clip(M["lampa"]-M["gardin"],0,1)
km=np.zeros((H,W),np.float32)
cv2.fillPoly(km,[np.int32(np.array([(1515,475),(1606,475),(1612,512),(1602,565),(1578,606),(1515,606)])*S)],1.0)
km=cv2.GaussianBlur(km,(0,0),9)[...,None]
B=B*(1-km)+np.roll(np.roll(B,int(118*S),0),int(1.5*S),1)*km
Kl=cv2.resize(K,(W//s,H//s),interpolation=cv2.INTER_AREA)
lag=lambda r: cv2.resize(r,(W//s,H//s),interpolation=cv2.INTER_AREA)
Bl=lag(B)
def fyll(r,m,q0):
    d=lag(r)-q0
    m2=cv2.dilate(m,np.ones((29,29))); ok=((m2<.02)&(np.abs(d).max(2)<40)&(np.ptp(d,axis=2)<14)).astype(np.float32); t=np.zeros_like(d); v=np.zeros_like(m)
    for sg in (12,25,70,200):
        q=max(1,sg//6); g=lambda x: cv2.resize(cv2.GaussianBlur(cv2.resize(x,(W//s//q,H//s//q),interpolation=cv2.INTER_AREA),(0,0),sg/q),(W//s,H//s),interpolation=cv2.INTER_LINEAR)
        c=g(ok); e=g(d*ok[...,None])/(c[...,None]+1e-4); w=(1-v)*np.clip(c*4,0,1); t+=e*w[...,None]; v+=w
    return cv2.resize(t/(v[...,None]+1e-4),(W,H),interpolation=cv2.INTER_LINEAR)
def byt(r,namn,src,sl):
    if not namn: return r
    u=np.max([M[n] for n in namn],axis=0)
    return r+cv2.resize(u,(W,H),interpolation=cv2.INTER_LINEAR)[...,None]*(src+fyll(r,u,sl)-r)
def steg(har):
    r=A.copy()
    if not har: return byt(r,list(M),K,Kl)
    r=byt(r,[n for n in ("kvist","korg") if {"kvist":"lampa","korg":"textil"}[n] not in har],B,Bl)
    return byt(r,[n for n in ("gardin","matta","tavlor","textil","lampad") if (n if n!="lampad" else "lampa") not in har],K,Kl)
har=[]; ut=[]
for i,n in enumerate([None,"gardin","matta","lampa","textil"],1):
    if n: har.append(n)
    ut.append(steg(har))
ut.append(V)
rng=np.random.default_rng(1)
for i,r in enumerate(ut,1):
    r=cv2.resize(r,(3840,2160),interpolation=cv2.INTER_AREA)
    cv2.imwrite(f"D{i}.png",np.clip(r+.5,0,255).astype(np.uint8),[cv2.IMWRITE_PNG_COMPRESSION,1])
rad=[]
for a in (0,2,4):
    rad.append(np.hstack([cv2.resize(cv2.imread(f"D{a+j}.png"),(1000,562),interpolation=cv2.INTER_AREA) for j in (1,2)]))
cv2.imwrite("Dark.jpg",np.vstack(rad),[1,90])
