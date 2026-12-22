import cv2,numpy as np,json
from scipy.interpolate import RBFInterpolator
from scipy.ndimage import distance_transform_edt as edt
D="/tmp/djup/"
im=cv2.imread("/home/user/rumiq-storefront/assets/img/look/mjuk-kvall-2400.webp").astype(np.float32); H,W=im.shape[:2]; k=W/1600
A=cv2.imread(D+"A.png",0); B=cv2.imread(D+"B.png",0)
slat=lambda m,s:((cv2.GaussianBlur(m.astype(np.float32),(0,0),s))>127).astype(np.uint8)
# jämna konturen, men låt lampskärmens veckade överkant och lågan vara skarpa
A1=slat(A,7); topp=np.zeros((H,W),bool); topp[int(95*k):int(135*k)]=1; topp[int(510*k):int(560*k),int(615*k):int(650*k)]=1; A1=np.where(topp,slat(A,1.5),A1); B1=slat(B,5)
el=lambda n:cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*n+1,2*n+1))
yy,xx=np.mgrid[0:H,0:W]
def spegla(img,hal):
    """hålet fylls med spegelbilden av det som ligger närmast utanför: behåller tygets struktur"""
    d,(iy,ix)=edt(hal,return_indices=True); ry=np.clip(2*iy-yy,0,H-1); rx=np.clip(2*ix-xx,0,W-1); inne=hal[ry,rx]; ry=np.where(inne,iy,ry); rx=np.where(inne,ix,rx)
    u=img[ry,rx]; m=cv2.GaussianBlur(u,(0,0),2.2); w=np.clip(d/40,0,1)[...,None]; u=u*(1-.5*w)+m*.5*w; return np.where(hal[...,None],u,img)
def ut(img,m):
    """färgen dras ut förbi kanten, så att ingen bakgrund följer med i den mjuka kanten"""
    inn=cv2.erode(m,el(3))>0; _,(iy,ix)=edt(~inn,return_indices=True); return np.where(inn[...,None],img,img[iy,ix])
def spara(n,img,m):
    a=cv2.GaussianBlur((cv2.erode(m,el(1))*255).astype(np.float32),(0,0),1.3); cv2.imwrite(D+n,np.dstack([np.clip(img,0,255),a]).astype(np.uint8))

P=lambda *q:(np.array(q,float)*k).astype(np.int32)
bord=np.zeros((H,W),np.uint8); cv2.fillPoly(bord,[P((140,664),(275,636),(540,620),(570,624),(600,650),(780,657),(856,676),(853,905),(140,905))],1)
lj=np.zeros((H,W),np.uint8); cv2.fillPoly(lj,[P((560,510),(680,510),(706,545),(790,560),(790,700),(560,700))],1); lj&=A1
# ljus och lampa: det av A som inte är bord, plus det som står på bordet
sto=cv2.imread(D+"sto.png",0); sto=np.where(topp,(sto>127).astype(np.uint8),slat(sto,5)); ljus=sto&lj; lampa=sto&(1-lj)
R=int(100*k)
def spara(n,img,m,mj=1.3):
    img=cv2.copyMakeBorder(np.clip(img,0,255).astype(np.uint8),R,R,R,R,cv2.BORDER_REFLECT); m=cv2.copyMakeBorder(m.astype(np.uint8),R,R,R,R,cv2.BORDER_REFLECT)
    a=cv2.GaussianBlur((cv2.erode(m,el(1))*255).astype(np.float32),(0,0),mj); cv2.imwrite(D+n+".png",np.dstack([img,a]).astype(np.uint8))
def mjuk(img,ok,om):
    """mjuk yta mellan kända punkter, för det som ligger långt in bakom något"""
    s=8; w=cv2.resize(ok.astype(np.float32),(W//s,H//s),interpolation=cv2.INTER_AREA); f=cv2.resize(img*ok[...,None],(W//s,H//s),interpolation=cv2.INTER_AREA)/np.maximum(w,1e-3)[...,None]; ka=w>.98
    _,(iy,ix)=edt(~ka,return_indices=True); f=f[iy,ix]; bas=f.copy()
    for _ in range(1500): f=np.where(ka[...,None],bas,cv2.blur(f,(3,3)))
    u=cv2.resize(f,(W,H),interpolation=cv2.INTER_CUBIC); r=np.random.default_rng(2); return u+cv2.GaussianBlur(r.normal(0,1,(H,W)).astype(np.float32),(0,0),1.1)[...,None]*4
spara("lampa",ut(im,lampa),lampa); spara("ljus",ut(im,ljus),ljus)
def nara(img,hal,s=5):
    """färgen i kanten fortsätter in i hålet, mjukt: skuggan under föremålet får vara kvar"""
    _,(iy,ix)=edt(hal,return_indices=True); u=img[iy,ix]; return cv2.GaussianBlur(u,(0,0),s)
hs_=cv2.dilate(sto,el(5))>0; ok=(bord>0)&~hs_; hx=hs_|(bord==0); sl=mjuk(im,ok,None); d=edt(hx); w=np.clip(d/45,0,1)[...,None]; tb=np.where(hx[...,None],nara(im,hx)*(1-w)+sl*w,im); spara("bord",ut(tb,bord),bord)
# soffan: verklig kontur där den syns, ritad där den ligger bakom lampan
rit=np.zeros((H,W),np.uint8); cv2.fillPoly(rit,[P((420,420),(560,404),(598,404),(600,340),(606,296),(614,278),(630,271),(700,270),(700,905),(420,905))],1)
kant=np.zeros((H,W),bool); kant[:,:int(700*k)]=1; Bm=slat(np.where(kant,rit,B1).astype(np.uint8)*255,4)
halA=cv2.dilate(A1,el(9))>0; ok=(Bm>0)&(B1>0)&~halA; mj=mjuk(im,ok,None); y0,y1,x0,x1=[int(v*k) for v in (305,370,680,745)]; pa=im[y0:y1,x0:x1]; tyg=np.clip(pa-cv2.GaussianBlur(pa,(0,0),6),-14,14); tyg=np.vstack([np.hstack([tyg,tyg[:,::-1]]),np.hstack([tyg[::-1],tyg[::-1,::-1]])]); tyg=np.tile(tyg,(H//tyg.shape[0]+1,W//tyg.shape[1]+1,1))[:H,:W]
d=edt(~ok); w=np.clip(d/22,0,1)[...,None]; b=np.where(ok[...,None],im,nara(im,~ok,4)*(1-w)+mj*w+tyg*.8); spara("soffa",ut(b,Bm),Bm)
hal=halA|(cv2.dilate(B1|Bm,el(12))>0); hal[int(366*k):int(425*k),int(420*k):int(625*k)]=1; hal[int(622*k):int(645*k),int(240*k):int(320*k)]=1
c=np.where(hal[...,None],mjuk(im,~hal,None),im); x0=int(1100*k)
for x in range(x0,W):
    y=np.nonzero(hal[:,x])[0]
    if len(y): y=y[0]-4; n=H-y; per=max(8,min(y-1,int(170*k))); t=np.arange(n)%(2*per); c[y:,x]=im[y-1-np.minimum(t,2*per-1-t),x]
spara("vagg",c,np.ones((H,W),np.uint8),.01)
# avstånd: 1/z är rakt över plana ytor; föremål har ett enda avstånd, det där de står
nx,ny=170,100; gx,gy=np.meshgrid(np.linspace(-100,1700,nx+1),np.linspace(-100,H/k+100,ny+1)); X,Y=gx.ravel(),gy.ravel(); Z={}
pl=lambda a:np.linalg.solve(np.array([[p[0],p[1],1] for p in a],float),np.array([1/p[2] for p in a]))
topp_=pl([(508,765,.86),(140,664,1.0),(853,675,1.06)]); T=lambda x,y:topp_[0]*x+topp_[1]*y+topp_[2]
kantY=np.where(X<508,664+(X-140)*(765-664)/(508-140),765+(X-508)*(675-765)/(853-508)); Z["bord"]=T(X,np.minimum(Y,kantY))
Z["lampa"]=np.full(len(X),T(410,664)); Z["ljus"]=np.full(len(X),T(632,680))
p=np.array([(440,420,1.6),(520,410,1.55),(610,280,2.0),(760,270,2.05),(620,600,1.35),(880,480,1.18),(880,900,1.14),(700,400,1.42),(850,350,1.75),(1000,500,1.62),(1150,400,1.85),(1200,520,1.8),(1400,280,2.7),(1470,460,2.7),(1700,500,2.5),(1400,570,2.0),(1600,700,1.95),(1600,905,1.8),(1050,850,1.12),(1390,780,1.35),(1050,560,1.3),(1200,650,1.38)],float); q=np.c_[X,Y]
Z["soffa"]=RBFInterpolator(p[:,:2]/1600,1/p[:,2],kernel="thin_plate_spline",smoothing=.002)(np.c_[np.clip(X,430,1700),np.clip(Y,265,905)]/1600)
p=np.array([(-100,0,1.75),(-100,900,1.65),(400,300,2.1),(800,100,2.7),(1100,100,3.3),(1190,300,3.4),(1700,100,3.5),(1700,900,3.5),(1100,900,3.3)],float); Z["vagg"]=RBFInterpolator(p[:,:2]/1600,1/p[:,2],kernel="linear")(q/1600)
print("lampa",1/Z["lampa"][0],"ljus",1/Z["ljus"][0])
json.dump({"nx":nx,"ny":ny,"z":{n:[round(float(x),4) for x in np.clip(v,.15,1.4)] for n,v in Z.items()}},open(D+"z.json","w"))
from PIL import Image
for n in Z: Image.open(D+n+".png").save(D+n+".webp",quality=90)
