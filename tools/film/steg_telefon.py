import cv2,numpy as np
S=5440/1800
B=cv2.imread("PM.png").astype(np.float32); A=cv2.imread("P2k.png").astype(np.float32); K=cv2.imread("PK0.png").astype(np.float32); V=cv2.imread("PKVk.png"); V=None if V is None else np.clip((V.astype(np.float32)/255)**0.86,0,1)*255
H,W=A.shape[:2]; s=4
def mask(polys,f):
    m=np.zeros((H//s,W//s),np.float32)
    for p in polys: cv2.fillPoly(m,[np.int32(np.array(p)*S/s)],1.0)
    m=cv2.GaussianBlur(m,(0,0),f*S/s); return m
M={}
M["gardin"]=mask([[(868,470),(1030,330),(1030,385),(945,470),(935,700),(938,1175),(945,1240),(862,1240),(862,700)]],4)
M["matta"]=mask([[(-30,1258),(770,1258),(912,1428),(912,1452),(-30,1452)]],3)
M["lampa"]=mask([[(868,460),(872,900),(888,940),(890,985),(872,1050),(862,1175),(840,1190),(835,1268),(712,1268),(716,1060),(700,1020),(690,930),(610,930),(640,880),(640,640),(760,470)]],5)
M["textil"]=mask([[(80,1005),(150,995),(230,1050),(345,1100),(345,1275),(80,1275)],[(400,945),(690,945),(712,975),(712,1030),(705,1112),(400,1112)]],4)
M["korg"]=mask([[(712,1118),(800,1118),(806,1135),(990,1135),(990,1350),(690,1350),(690,1285),(712,1262)]],4)
M["tavlor"]=mask([[(208,628),(612,628),(612,918),(208,918)]],4)
# delar inte pixlar: senare masker far foretrade i ordning
ordn=["korg","gardin","textil","matta","tavlor","lampa"]; tot=np.zeros_like(M["gardin"])
for n in ordn:
    pass
M["kvist"]=mask([[(850,925),(895,925),(905,960),(895,1005),(872,1020),(850,1020)]],3)
D=cv2.resize(A-K,(W//s,H//s),interpolation=cv2.INTER_AREA)
low=np.abs(D).max(2)<12
big={n:cv2.resize(M[n],(W,H),interpolation=cv2.INTER_LINEAR)[...,None] for n in M}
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
    r=byt(r,[n for n in ("lampa","kvist","korg") if {"lampa":"lampa","kvist":"lampa","korg":"textil"}[n] not in har],B,Bl)
    return byt(r,[n for n in ("gardin","matta","tavlor","textil") if n not in har],K,Kl)
har=[]; ut=[]
for i,n in enumerate([None,"gardin","matta","lampa","textil"],1):
    if n: har.append(n)
    ut.append(steg(har))
ut.append(V) if V is not None else None
rng=np.random.default_rng(1)
for i,r in enumerate(ut,1):
    r=cv2.resize(r,(1620,2880),interpolation=cv2.INTER_AREA)
    cv2.imwrite(f"M{i}.png",np.clip(r+.5,0,255).astype(np.uint8),[cv2.IMWRITE_PNG_COMPRESSION,1])
cv2.imwrite("Mark.jpg",np.hstack([cv2.resize(cv2.imread(f"M{i}.png"),(506,900),interpolation=cv2.INTER_AREA) for i in (1,2,3,4,5,6)]),[1,90])
