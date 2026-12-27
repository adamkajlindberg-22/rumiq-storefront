"""frozen graph -> modell.bin + modell.json: batch norm folded into the weights, 8 bits per weight with one scale per channel"""
import os, json; os.environ["TF_CPP_MIN_LOG_LEVEL"]="3"
import numpy as np, tensorflow as tf
gd=tf.compat.v1.GraphDef(); gd.ParseFromString(open("zoo/deeplabv3_mnv2_ade20k_train_2018_12_03/frozen_inference_graph.pb","rb").read())
g=tf.Graph()
with g.as_default(): tf.import_graph_def(gd,name="")
s=tf.compat.v1.Session(graph=g); val=lambda t: s.run(t)
bns={}
for o in g.get_operations():
    if o.type.startswith("FusedBatchNorm"): bns[o.name.split("/BatchNorm")[0]]=o
L=[]; blob=[]; off=0
def put(a):
    global off
    b=a.tobytes(); r=off; blob.append(b); off+=len(b); pad=(-off)%4; blob.append(b"\0"*pad); off+=pad; return r
for o in g.get_operations():
    if o.type not in("Conv2D","DepthwiseConv2dNative"): continue
    dw=o.type[0]=="D"; w=val(o.inputs[1]).astype("float32"); nm=o.name; key=nm.rsplit("/",1)[0]; bias=None
    if key in bns: b=bns[key]; ga,be,me,va=[val(b.inputs[i]) for i in(1,2,3,4)]; k=ga/np.sqrt(va+b.get_attr("epsilon")); bias=be-me*k; w=w*(k.reshape(1,1,-1,1) if dw else k)
    else:
        ba=[x for x in g.get_operations() if x.type=="BiasAdd" and x.name.startswith(key)][0]; bias=val(ba.inputs[1])
    dil=1
    if dw and o.inputs[0].op.type=="SpaceToBatchND": dil=int(val(o.inputs[0].op.inputs[1])[0])
    st=o.get_attr("strides")[1]; ch=w.reshape(-1,w.shape[2]) if dw else w.reshape(-1,w.shape[3])
    sc=np.maximum(np.abs(w).max(axis=(0,1,3)) if dw else np.abs(w).max(axis=(0,1,2)),1e-8)/127
    q=np.round(w/(sc.reshape(1,1,-1,1) if dw else sc)).astype("int8")
    L.append({"n":key.replace("MobilenetV2/","").replace("expanded_conv","b"),"d":int(dw),"s":list(w.shape),"st":st,"dl":dil,"w":put(q),"q":put(sc.astype("float32")),"b":put(bias.astype("float32"))})
open("modell.bin","wb").write(b"".join(blob)); json.dump(L,open("modell.json","w"),separators=(",",":"))
print(len(L),"layers",off,"bytes"); print([ (l["n"],l["s"],l["st"],l["dl"]) for l in L][:6], [(l["n"],l["st"],l["dl"]) for l in L if l["d"]], [l["n"] for l in L][-5:])
