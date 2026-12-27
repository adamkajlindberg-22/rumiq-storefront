"""Väggens mask för exempelrummen i Måla väggen: assets/syn/vagg-<rum>.webp. Ny rumsbild: lägg märken i masker.json
([1 = vägg, 2 = inte vägg, bredd i %, [x, y], ...]) och kör  python3 tools/syn/masker.py vardagsrum,kok [mapp för provbilder].
Titta alltid på provbilderna i full storlek efteråt."""
import http.server, socketserver, sys, threading, base64, io, json
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright
D = sys.argv[2] + "/" if len(sys.argv) > 2 else ""; R = str(Path(__file__).resolve().parent.parent.parent) + "/"
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a): pass
    def translate_path(s,p): return R+p.split("?")[0][1:]
srv=socketserver.ThreadingTCPServer(("127.0.0.1",0),H); srv.daemon_threads=True; threading.Thread(target=srv.serve_forever,daemon=True).start(); U=f"http://127.0.0.1:{srv.server_address[1]}/"
M=json.load(open(R+"tools/syn/masker.json")); want=sys.argv[1].split(",") if len(sys.argv)>1 else list(M)
JS="""async([s,marks])=>{const img=new Image();img.src=s;await img.decode();const V=RQ.syn,o=await V.readWall(img);const W=960,H=Math.round(W*img.naturalHeight/img.naturalWidth);
const m=await V.vagg(img,o,W,marks);const f=V.fin(img,m,1600,Math.round(1600*img.naturalHeight/img.naturalWidth));const c=document.createElement('canvas');c.width=f.iw;c.height=f.ih;const x=c.getContext('2d'),d=x.createImageData(f.iw,f.ih);for(let i=0;i<f.al.length;i++){d.data[i*4]=d.data[i*4+1]=d.data[i*4+2]=f.al[i];d.data[i*4+3]=255;}x.putImageData(d,0,0);const mask=c.toDataURL('image/png');
const out=['#2F4152','#A9B49A'].map(h=>{const e=new ImageData(new Uint8ClampedArray(f.src.data),f.iw,f.ih);V.mala(f,h,e.data);x.putImageData(e,0,0);return c.toDataURL('image/jpeg',.94)});return{mask,out}}"""
im=lambda u:Image.open(io.BytesIO(base64.b64decode(u.split(",")[1])))
with sync_playwright() as p:
    b=p.chromium.launch(); g=b.new_page(); g.on("pageerror",lambda e:print("FEL",str(e)[:300])); g.route("**/start",lambda r:r.fulfill(body="<!doctype html><base href='/'><script>window.RQ={}</script><script src='/assets/js/vagg.js'></script><script src='/assets/js/syn.js'></script>",content_type="text/html")); g.goto(U+"start")
    for k in want:
        f,marks=M[k]; o=g.evaluate(JS,[U+"assets/img/rum/"+f+"-1600.webp",marks]); m=im(o["mask"]).convert("L"); m.save(R+f"assets/syn/vagg-{k}.webp",quality=88,method=6); print(k)
        if D: [im(u).save(D + f"s-{k}-{i + 1}.jpg", quality=92) for i, u in enumerate(o["out"])]
    b.close()
