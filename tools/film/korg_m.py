import cv2,numpy as np
from tavlor_f import fyllkvot
S=5440/1800; L=lambda n:cv2.imread(n).astype(np.float32)+1
A,N=L("P2t.png"),L("P4.png")
def m(p,f):
    x=np.zeros(A.shape[:2],np.float32); cv2.fillPoly(x,[np.int32(np.array(p)*S)],1.0); return cv2.GaussianBlur(x,(0,0),f*S)
ny=m([(712,1118),(800,1118),(806,1135),(990,1135),(990,1350),(690,1350),(690,1285),(712,1262)],3)
def in_(R,b,mm,kv):
    x0,y0,x1,y1=[int(v*S) for v in b]; c=lambda I:I[y0:y1,x0:x1]
    q=fyllkvot(c(kv[0]),c(kv[1]),c(mm)) if kv else 1.0
    R[y0:y1,x0:x1]=c(R)*(1-c(mm)[...,None])+c(N)*q*c(mm)[...,None]
b2=(560,960,1011,1500)
F=A.copy(); in_(F,b2,ny,(A,N)); cv2.imwrite("P2k.png",np.clip(F-1+.5,0,255).astype(np.uint8))
N=L("PKV3.png"); V=L("PKVt.png"); in_(V,b2,ny,(V,N)); cv2.imwrite("PKVk.png",np.clip(V-1+.5,0,255).astype(np.uint8))
