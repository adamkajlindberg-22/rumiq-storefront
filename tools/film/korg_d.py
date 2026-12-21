import cv2,numpy as np
from tavlor_f import fyllkvot
S=5440/1800; L=lambda n:cv2.imread(n).astype(np.float32)+1
A,V,N=L("A2.png"),L("KV2.png"),L("A3.png")
def m(p,f):
    x=np.zeros(A.shape[:2],np.float32); cv2.fillPoly(x,[np.int32(np.array(p)*S)],1.0); return cv2.GaussianBlur(x,(0,0),f*S)
gam=m([(270,600),(640,600),(640,765),(628,775),(622,826),(360,830),(270,780)],4)
ny=m([(1508,645),(1715,645),(1722,760),(1735,890),(1500,890),(1500,760)],4)
def in_(R,b,mm,kv):
    x0,y0,x1,y1=[int(v*S) for v in b]; c=lambda I:I[y0:y1,x0:x1]
    q=fyllkvot(c(kv[0]),c(kv[1]),c(mm)) if kv else 1.0
    R[y0:y1,x0:x1]=c(R)*(1-c(mm)[...,None])+c(N)*q*c(mm)[...,None]
b1,b2=(120,480,760,940),(1380,520,1799,1010)
F=A.copy(); [in_(F,b,mm,(A,N)) for b,mm in ((b1,gam),(b2,ny))]; cv2.imwrite("A2k.png",np.clip(F-1+.5,0,255).astype(np.uint8))
"""gardin mm utan korg: A2 dar nya korgen star"""
G=A.copy(); in_(G,b1,gam,(A,N)); cv2.imwrite("B2k.png",np.clip(G-1+.5,0,255).astype(np.uint8))
N=L("KV3.png"); [in_(V,b,mm,(V,N)) for b,mm in ((b1,gam),(b2,ny))]; cv2.imwrite("KV2k.png",np.clip(V-1+.5,0,255).astype(np.uint8))
