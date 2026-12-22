import cv2,numpy as np
d=cv2.imread("M4_fore.png").astype(np.float32); e=cv2.imread("M5.png").astype(np.float32); H,W=d.shape[:2]
P=np.array([(880,1420),(1190,1420),(1146,1566),(1200,1592),(1192,1625),(1192,1700),(1146,1668),(1110,1645),(1051,1632),(1051,1534),(880,1534)],np.int32); m=np.zeros((H,W),np.float32); cv2.fillPoly(m,[P],1)
ok=cv2.erode(m,np.ones((7,7))); ok[1560:,:1108]=0; g=lambda x,q: cv2.GaussianBlur(x,(0,0),q)
dl=g((e-d)*ok[...,None],22)/(g(ok,22)[...,None]+2e-3)
v=g(m,1.4)*np.clip((np.arange(H)[:,None]-1420)/90,0,1)*np.clip((1190-np.arange(W)[None])/25,0,1); xx=np.arange(W)[None]; v*=np.where(np.arange(H)[:,None]<1536,np.clip((xx-880)/200,0,1)**1.0,1); dl=g(dl,14)*1.0; print("max",np.abs(dl*v[...,None]).max((0,1)))
cv2.imwrite("M4.png",np.clip(d+dl*v[...,None]+.5,0,255).astype(np.uint8),[16,1])
