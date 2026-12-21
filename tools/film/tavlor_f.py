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
