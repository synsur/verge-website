"""Turns the CC0 wave photo into a seamless loop: two-phase flow advection plus ballistic spray."""
import sys, subprocess, numpy as np, cv2
from multiprocessing import Pool
SRC='assets/img/wave.webp'   # run from the site root; writes wave-master.mp4, then encode with x264 crf 27 veryslow +faststart
W,H,FPS,SEC=1280,720,30,6
N=FPS*SEC
img=cv2.imread(SRC).astype(np.float32); img=cv2.resize(img,(W,H),interpolation=cv2.INTER_AREA)
k=W/1500
yy,xx=np.mgrid[0:H,0:W].astype(np.float32); X,Y=xx/k,yy/k
def poly(pts,blur):
    m=np.zeros((H,W),np.float32); cv2.fillPoly(m,[np.round(np.array(pts)*k).astype(np.int32)],1); return cv2.GaussianBlur(m,(0,0),blur*k)
face=poly([(20,575),(150,480),(330,385),(430,265),(560,225),(760,205),(860,185),(1000,200),(1180,225),(1330,250),(1500,275),(1500,770),(1100,765),(700,740),(0,725)],16)
curtain=poly([(0,215),(250,205),(430,215),(400,300),(320,385),(180,455),(20,560),(0,560)],20)
crest=poly([(250,215),(450,165),(560,140),(700,150),(820,135),(900,150),(1100,160),(1300,165),(1500,190),(1500,235),(1300,215),(1100,195),(900,180),(760,195),(640,190),(440,225),(300,330)],12)
foam=poly([(0,752),(500,748),(900,762),(1500,785),(1500,860),(0,860)],8)
sky=poly([(0,-20),(1500,-20),(1500,120),(800,118),(0,120)],10)
# the face: water runs along the trough, climbs, and is thrown back over the lip
cx,cy=640,400; dx,dy=(X-cx)/760,(Y-cy)/330
r=np.sqrt(dx*dx+dy*dy)+1e-3
ux,uy=dy/r*1.15, -dx/r*.8
ux=ux-.10; uy=uy-.42*np.clip(1-np.abs(dx),0,1)
sp=np.clip(r,.25,1.0)
fx=face*ux*sp*108; fy=face*uy*sp*108
fx+=curtain*-6; fy+=curtain*116
fx=fx*(1-.8*crest)+crest*-20; fy=fy*(1-.8*crest)+crest*-20
fx+=foam*-30; fx+=sky*-26
fx=cv2.GaussianBlur(fx,(0,0),9*k)*k; fy=cv2.GaussianBlur(fy,(0,0),9*k)*k
rng=np.random.default_rng(7)
noise=cv2.GaussianBlur(rng.random((H,W)).astype(np.float32),(0,0),70*k); noise=(noise-noise.min())/(np.ptp(noise))
CYC=2                                      # flow cycles per loop
# spray: parametric droplets leaving the crest, each loops a whole number of times
M=2300; cxs=rng.uniform(230,1480,M)
crest_y=np.interp(cxs,[230,440,560,700,820,900,1100,1300,1500],[300,190,160,172,152,165,178,186,212])
vx=rng.normal(-34,20,M); vy=-np.abs(rng.normal(46,34,M)); g=34.
off=rng.random(M); life=rng.uniform(1.4,3.0,M); reps=np.maximum(1,np.round(SEC/life)); life=SEC/reps
size=rng.choice([.55,.8,1.15,1.7],M,p=[.42,.33,.19,.06]); amp=rng.uniform(.25,.95,M)
def spray(t):
    S=3; L=np.zeros((H,W),np.float32)
    a=((t/life)+off)%1; s=a*life
    x=(cxs+vx*s+7*np.sin(6.28*(a+off)))*k; y=(crest_y+vy*s+.5*g*s*s)*k
    al=amp*np.clip(a*9,0,1)*(1-a)**1.3
    for xi,yi,ai,zi in zip(x,y,al,size):
        if 2<xi<W-3 and 2<yi<H-3: cv2.circle(L,(int(xi*16),int(yi*16)),int(zi*k*16)+5,float(ai),-1,cv2.LINE_AA,4)
    return cv2.GaussianBlur(L,(0,0),.6)
def frame(i):
    cv2.setNumThreads(1)
    t=i/N; acc=np.zeros_like(img); tot=np.zeros((H,W),np.float32)
    for p in (0,.5):
        ph=(t*CYC+p+noise*.55)%1; w=1-np.abs(2*ph-1); w=w*w*(3-2*w); d=ph-.5
        s=cv2.remap(img,xx-fx*d,yy-fy*d,cv2.INTER_CUBIC,borderMode=cv2.BORDER_REFLECT)
        acc+=s*w[...,None]; tot+=w
    out=acc/np.maximum(tot,1e-3)[...,None]
    L=spray(t*SEC)[...,None]*.85; out=out*(1-L)+np.array([252,250,246],np.float32)*L
    return np.clip(out,0,255).astype(np.uint8).tobytes()
if __name__=='__main__':
    ff=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','bgr24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-c:v','libx264','-crf','12','-preset','fast','-pix_fmt','yuv420p','wave-master.mp4'],stdin=subprocess.PIPE)
    with Pool(8) as p:
        for b in p.imap(frame,range(N),chunksize=4): ff.stdin.write(b)
    ff.stdin.close(); ff.wait()
