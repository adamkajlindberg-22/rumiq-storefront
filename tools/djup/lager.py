import cv2,numpy as np
D="/tmp/djup/"
im=cv2.imread("/home/user/rumiq-storefront/assets/img/look/mjuk-kvall-2400.webp"); H,W=im.shape[:2]; k=W/1600
P=lambda pts:(np.array(pts,float)*k).astype(np.int32)
def seg(polys,inner,outer,it=6):
    m=np.zeros((H,W),np.uint8)
    for p in polys: cv2.fillPoly(m,[P(p)],255)
    e=lambda n:cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*n+1,2*n+1))
    fg=cv2.erode(m,e(inner)); bg=cv2.dilate(m,e(outer)); g=np.full((H,W),cv2.GC_BGD,np.uint8); g[bg>0]=cv2.GC_PR_BGD; g[m>0]=cv2.GC_PR_FGD; g[fg>0]=cv2.GC_FGD
    a,b=np.zeros((1,65)),np.zeros((1,65)); cv2.grabCut(im,g,None,a,b,it,cv2.GC_INIT_WITH_MASK)
    r=((g==1)|(g==3)).astype(np.uint8)*255; n,l,st,_=cv2.connectedComponentsWithStats(r); keep=np.zeros_like(r)
    for i in range(1,n):
        if st[i,4]>4000: keep[l==i]=255
    inv=255-keep; n,l,st,_=cv2.connectedComponentsWithStats(inv)
    for i in range(1,n):
        if st[i,4]<4000: keep[l==i]=255
    return keep
shade=[(318,112),(498,112),(524,150),(657,350),(640,366),(560,374),(420,378),(280,374),(180,364),(155,352),(300,150)]
stem=[(398,368),(428,368),(428,394),(398,394)]
base=[(338,392),(350,386),(478,386),(490,393),(490,416),(535,450),(553,505),(545,560),(503,655),(470,672),(410,676),(350,671),(326,655),(282,560),(276,500),(292,455),(340,418)]
candle=[(567,550),(600,541),(660,540),(702,550),(700,572),(735,566),(765,595),(778,640),(772,672),(745,688),(722,684),(700,668),(696,682),(640,692),(580,684),(568,665)]
flame=[(633,520),(641,540),(637,556),(629,556),(627,540)]
table=[(140,664),(275,636),(540,620),(570,624),(600,650),(780,657),(856,676),(853,905),(140,905)]
A=np.zeros((H,W),np.uint8)
for q,i,o in (([shade],14,10),([base],12,10),([candle],8,8)): A|=seg(q,i,o)
T=A.copy()
for q in (stem,flame): cv2.fillPoly(T,[P(q)],255)
cv2.imwrite(D+'sto.png',T)
t=np.zeros((H,W),np.uint8); cv2.fillPoly(t,[P(table)],255); A|=t
for q in (stem,flame): cv2.fillPoly(A,[P(q)],255)
soffa=[(500,410),(560,402),(600,404),(604,300),(625,272),(760,268),(738,210),(760,207),(930,230),(1030,207),(1052,243),(975,228),(1100,252),(1198,239),(1215,263),(1395,265),(1410,280),(1476,455),(1476,470),(1600,484),(1600,905),(500,905)]
B=seg([soffa],14,14); cv2.fillPoly(B,[P([(500,430),(620,420),(1280,560),(1600,500),(1600,905),(500,905)])],255)
cv2.imwrite(D+"A.png",A); cv2.imwrite(D+"B.png",B)
v=im.copy(); c=lambda m,f:cv2.drawContours(v,cv2.findContours(m,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE)[0],-1,f,3); c(B,(255,80,0)); c(A,(0,0,255)); cv2.imwrite(D+"v.jpg",cv2.resize(v,(1600,905)))
