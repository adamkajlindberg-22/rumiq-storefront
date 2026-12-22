import cv2,numpy as np
# jämnar ljuset på väggen mellan soffan och lampan i steg 4 (mallen är klippets ruta 18, där väggen syns utan kuddar)
d=cv2.imread("D4_fore.png").astype(np.float32); W,H=3840,2160
s=cv2.resize(d,(1920,1080),interpolation=cv2.INTER_AREA); f=lambda n: cv2.imread(f"k_d4/{n:03d}.png").astype(np.float32)
mal=np.mean([f(i) for i in (19,20,21,22)],0); s5=cv2.resize(cv2.imread("D5.png"),(1920,1080),interpolation=cv2.INTER_AREA).astype(np.float32); mal+=np.median((s5-f(73))[480:640,1400:1470].reshape(-1,3),0)
P=np.array([(1270,470),(1492,470),(1474,566),(1512,592),(1512,652),(1476,652),(1468,631),(1440,618),(1386,605),(1386,541),(1270,543)],np.int32)
m=np.zeros((1080,1920),np.float32); cv2.fillPoly(m,[P],1); inn=cv2.erode(m,np.ones((5,5)))
g=lambda x,q: cv2.GaussianBlur(x,(0,0),q)
dl=g((mal-s)*inn[...,None],7)/(g(inn,7)[...,None]+1e-3)
v=g(m,1.1)*np.clip((np.arange(1080)[:,None]-470)/70,0,1); v*=np.clip((1512-np.arange(1920)[None])/30,0,1)
v*=np.where(np.arange(1080)[:,None]<542,np.clip((np.arange(1920)[None]-1270)/140,0,1),1)
print("rattning max",np.abs(dl*v[...,None]).max((0,1)))
o=d+cv2.resize(dl*v[...,None],(W,H),interpolation=cv2.INTER_CUBIC); cv2.imwrite("D4.png",np.clip(o+.5,0,255).astype(np.uint8),[16,1])
