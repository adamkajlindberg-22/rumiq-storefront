import sys,threading,http.server,socketserver,subprocess,math,time
from playwright.sync_api import sync_playwright
D="/tmp/djup/"
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a): pass
srv=socketserver.ThreadingTCPServer(("127.0.0.1",0),lambda *a,**k:H(*a,directory=D,**k)); srv.daemon_threads=True; threading.Thread(target=srv.serve_forever,daemon=True).start()
lage,w,h,dpr,ut=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]),float(sys.argv[4]),sys.argv[5]
FPS=30
with sync_playwright() as p:
    b=p.chromium.launch(args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]); pg=b.new_page(viewport={"width":w,"height":h},device_scale_factor=dpr); pg.goto(f"http://127.0.0.1:{srv.server_address[1]}/prov.html"); pg.evaluate("init()")
    if lage=="stopp":
        for i,(q,mx) in enumerate([(0,0),(.5,0),(1,0),(1,-1),(1,1)]): pg.evaluate(f"rita({q},{mx},0,1,{2 if i==2 else -1})"); pg.screenshot(path=D+f"s{i}.png")
    else:
        ff=subprocess.Popen(["ffmpeg","-y","-loglevel","error","-f","image2pipe","-framerate",str(FPS),"-c:v","mjpeg","-i","-","-c:v","libx264","-crf","17","-preset","fast","-pix_fmt","yuv420p","-movflags","+faststart",ut],stdin=subprocess.PIPE); t0=time.time(); n=int(FPS*12)
        for i in range(n):
            s=i/FPS; q=min(1,max(0,(s-.8)/5)); m=max(0,min(1,(s-6)/.8))*max(0,min(1,(11.6-s)/.6)); mx=m*math.sin((s-6)*1.7); my=m*.6*math.sin((s-6)*1.1); card=([0,2,3] if w>h else [2,3,2])[int((s-6.4)/1.7)] if 6.4<=s<11.5 else -1; co=min(1,((s-6.4)%1.7)/.25,(1.7-(s-6.4)%1.7)/.25)
            pg.evaluate(f"rita({q},{mx},{my},{s},{card},{co})"); ff.stdin.write(pg.screenshot(type="jpeg",quality=95))
        ff.stdin.close(); ff.wait(); print(ut,n,"rutor",round(time.time()-t0),"s")
