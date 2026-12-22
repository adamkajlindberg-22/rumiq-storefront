import cv2,numpy as np
def stang(im,p0,p1,r0,r1,knopp,skugga):
    h,w=im.shape[:2]; f=im.astype(np.float32); y,x=np.mgrid[0:h,0:w].astype(np.float32)
    p0,p1=np.array(p0,np.float32),np.array(p1,np.float32); d=p1-p0; L=np.hypot(*d); d/=L
    t=(x-p0[0])*d[0]+(y-p0[1])*d[1]; s=-(x-p0[0])*d[1]+(y-p0[1])*d[0]; r=r0+(r1-r0)*np.clip(t/L,0,1)
    a=np.clip(r-np.abs(s)+.5,0,1)*np.clip(t+.5,0,1)
    k=np.hypot(x-p0[0],y-p0[1]); ak=np.clip(knopp-k+.5,0,1)
    sk=cv2.GaussianBlur(np.maximum(a,ak),(0,0),knopp*.9); sk=np.roll(np.roll(sk,int(skugga[1]),0),int(skugga[0]),1)
    f*=(1-.28*sk)[...,None]
    n=np.clip(s/np.maximum(r,1),-1,1); ljus=30+34*np.exp(-((n+.45)/.28)**2); c=np.stack([ljus*.86,ljus*.95,ljus],2)
    f=f*(1-a[...,None])+c*a[...,None]
    nk=np.hypot(x-(p0[0]-knopp*.3),y-(p0[1]-knopp*.35))/knopp; lk=30+36*np.exp(-(nk/.4)**2); ck=np.stack([lk*.86,lk*.95,lk],2)
    return np.clip(f*(1-ak[...,None])+ck*ak[...,None]+.5,0,255).astype(np.uint8)
if __name__=="__main__":
    q=3840/1800; d=cv2.imread("D1.png"); o=stang(d,(1591.5*q,46.5*q),(1700*q,-15*q),2.1*q,3.2*q,4.6*q,(-14,14)); cv2.imwrite("D1s.png",o)
    g=1620/1012; m=cv2.imread("M1.png"); m2=cv2.imread("M2.png")
    e=stang(m,(868*g,494*g),(1014*g,361*g),2.0*g,3.4*g,4.3*g,(-10,10))
    x=np.arange(m.shape[1],dtype=np.float32); b=np.clip((x-965*g)/(10*g),0,1)[None,:,None]; y0,y1=int(330*g),int(450*g)
    e[y0:y1]=(e[y0:y1]*(1-b)+m2[y0:y1]*b).astype(np.uint8); cv2.imwrite("M1s.png",e)
    A=[cv2.resize(i[0:int(110*q),int(1560*q):int(1760*q)],(900,495)) for i in (o,cv2.imread("D2.png"))]; B=[cv2.resize(i[int(330*g):int(530*g),int(850*g):int(1012*g)],(900,1100)) for i in (e,m2)]
    cv2.imwrite("koll.jpg",np.vstack([np.hstack(A),np.hstack(B)]))
