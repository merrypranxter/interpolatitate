import os,re,ctypes as C
os.environ['EGL_PLATFORM']='surfaceless'
E=C.CDLL('libEGL.so.1');G=C.CDLL('libGLESv2.so.2')
P=C.c_void_p;I=C.c_int;U=C.c_uint;F=C.c_float
def bind(lib,name,restype,args):
 f=getattr(lib,name);f.restype=restype;f.argtypes=args;return f
eglGetDisplay=bind(E,'eglGetDisplay',P,[P]);eglInitialize=bind(E,'eglInitialize',U,[P,C.POINTER(I),C.POINTER(I)])
eglChooseConfig=bind(E,'eglChooseConfig',U,[P,C.POINTER(I),C.POINTER(P),I,C.POINTER(I)])
eglBindAPI=bind(E,'eglBindAPI',U,[U]);eglCreatePbufferSurface=bind(E,'eglCreatePbufferSurface',P,[P,P,C.POINTER(I)])
eglCreateContext=bind(E,'eglCreateContext',P,[P,P,P,C.POINTER(I)]);eglMakeCurrent=bind(E,'eglMakeCurrent',U,[P,P,P,P])
d=eglGetDisplay(None);major=I();minor=I()
assert d and eglInitialize(d,C.byref(major),C.byref(minor)), 'EGL init failed'
assert eglBindAPI(0x30a0)
attrs=(I*13)(0x3033,1,0x3040,4,0x3024,8,0x3023,8,0x3022,8,0x3021,8,0x3038);cfg=P();count=I()
assert eglChooseConfig(d,attrs,C.byref(cfg),1,C.byref(count)) and count.value
sa=(I*5)(0x3057,8,0x3056,8,0x3038);surf=eglCreatePbufferSurface(d,cfg,sa);ca=(I*3)(0x3098,2,0x3038);ctx=eglCreateContext(d,cfg,None,ca)
assert surf and ctx and eglMakeCurrent(d,surf,surf,ctx)
create=bind(G,'glCreateShader',U,[U]);source=bind(G,'glShaderSource',None,[U,I,C.POINTER(C.c_char_p),C.POINTER(I)]);compile=bind(G,'glCompileShader',None,[U]);get=bind(G,'glGetShaderiv',None,[U,U,C.POINTER(I)]);log=bind(G,'glGetShaderInfoLog',None,[U,I,C.POINTER(I),C.c_char_p])
createProgram=bind(G,'glCreateProgram',U,[]);attach=bind(G,'glAttachShader',None,[U,U]);link=bind(G,'glLinkProgram',None,[U]);getp=bind(G,'glGetProgramiv',None,[U,U,C.POINTER(I)]);logp=bind(G,'glGetProgramInfoLog',None,[U,I,C.POINTER(I),C.c_char_p])
def shader(kind,s,label):
 sh=create(kind);ptr=C.c_char_p(s.encode());source(sh,1,C.byref(ptr),None);compile(sh);ok=I();get(sh,0x8B81,C.byref(ok))
 if not ok.value:
  info=C.create_string_buffer(4096);log(sh,4096,None,info);raise RuntimeError(label+': '+info.value.decode())
 return sh
h=open('index.html').read();vertex=re.search(r"const vertex='([^']+)';",h).group(1)
v=shader(0x8B31,vertex,'vertex')
programs={}
for name in ['frag','feedbackFrag','neuralAtlasBody']:
 s=re.search(r'const '+name+r'=`([\s\S]+?)`;',h).group(1)
 if name=='neuralAtlasBody':s=re.search(r'const frag=`([\s\S]+?)`;',h).group(1).split('void main(){')[0]+s
 fs=shader(0x8B30,s,name);p=createProgram();attach(p,v);attach(p,fs);link(p);ok=I();getp(p,0x8B82,C.byref(ok))
 if not ok.value:
  info=C.create_string_buffer(4096);logp(p,4096,None,info);raise RuntimeError(name+' link: '+info.value.decode())
 programs[name]=p
 print('PASS:',name,'GLES2 compile + link')
p=programs['feedbackFrag'];use=bind(G,'glUseProgram',None,[U]);use(p)
loc=bind(G,'glGetUniformLocation',I,[U,C.c_char_p]);u1i=bind(G,'glUniform1i',None,[I,I]);u1f=bind(G,'glUniform1f',None,[I,F])
gen=bind(G,'glGenTextures',None,[I,C.POINTER(U)]);active=bind(G,'glActiveTexture',None,[U]);bt=bind(G,'glBindTexture',None,[U,U]);param=bind(G,'glTexParameteri',None,[U,U,I]);teximg=bind(G,'glTexImage2D',None,[U,I,I,I,I,I,U,U,P])
copy=bind(G,'glCopyTexSubImage2D',None,[U,I,I,I,I,I,I,I]);viewport=bind(G,'glViewport',None,[I,I,I,I]);draw=bind(G,'glDrawArrays',None,[U,I,I]);read=bind(G,'glReadPixels',None,[I,I,I,I,U,U,P])
err=bind(G,'glGetError',U,[])
gb=bind(G,'glGenBuffers',None,[I,C.POINTER(U)]);bb=bind(G,'glBindBuffer',None,[U,U]);bd=bind(G,'glBufferData',None,[U,C.c_ssize_t,P,U]);al=bind(G,'glGetAttribLocation',I,[U,C.c_char_p]);ea=bind(G,'glEnableVertexAttribArray',None,[U]);ap=bind(G,'glVertexAttribPointer',None,[U,I,U,U,I,P])
buf=U();gb(1,C.byref(buf));bb(0x8892,buf);verts=(F*12)(-1,-1,1,-1,-1,1,-1,1,1,-1,1,1);bd(0x8892,C.sizeof(verts),verts,0x88E4)
a=al(p,b'p');ea(a);ap(a,2,0x1406,0,0,None)
ts=(U*2)();gen(2,ts)
def upload(i,rgb):
 active(0x84c0+4+i);bt(0xde1,ts[i]);data=(C.c_ubyte*256)(*(list(rgb)+[255])*64)
 for k,v in [(0x2801,0x2601),(0x2800,0x2601),(0x2802,0x812f),(0x2803,0x812f)]:param(0xde1,k,v)
 teximg(0xde1,0,0x1908,8,8,0,0x1908,0x1401,data)
u1i(loc(p,b'uCurrent'),4);u1i(loc(p,b'uHistory'),5)
for k in ['uAdvection','uTwist','uExpansion','uSplit','uMode','uTime']:u1f(loc(p,k.encode()),0.)
u1f(loc(p,b'uStep'),1.);u1f(loc(p,b'uAspect'),1.);viewport(0,0,8,8)
def sample(retention):
 u1f(loc(p,b'uRetention'),retention);draw(4,0,6);out=(C.c_ubyte*4)();read(4,4,1,1,0x1908,0x1401,out);assert err()==0;return tuple(out)[:3]
upload(0,(0,0,255));upload(1,(255,0,0));first=sample(.5)
assert all(abs(a-b)<=2 for a,b in zip(first,(128,0,128))), first
active(0x84c0+5);bt(0xde1,ts[1]);copy(0xde1,0,0,0,0,0,8,8);assert err()==0
upload(0,(0,255,0));second=sample(.5)
assert all(abs(a-b)<=2 for a,b in zip(second,(64,128,64))),second
assert sample(0.)==(0,255,0)
print('PASS: actual GPU recursive history pass',first,'→',second,'; zero retention preserves source')

# Exercise the new base shader branches, including atlas reverse sampling and exact endpoints.
p=programs['frag'];use(p)
a=al(p,b'p');ea(a);ap(a,2,0x1406,0,0,None)
btids=(U*6)();gen(6,btids)
def bind_base(i,unit,w,h,rgba):
 active(0x84c0+unit);bt(0xde1,btids[i])
 for k,v in [(0x2801,0x2601),(0x2800,0x2601),(0x2802,0x812f),(0x2803,0x812f)]:param(0xde1,k,v)
 dat=(C.c_ubyte*len(rgba))(*rgba);teximg(0xde1,0,0x1908,w,h,0,0x1908,0x1401,dat)
for n,i in [('a',0),('b',1),('fa',2),('fb',3),('spectrumAtlas',6),('paintMask',7)]:u1i(loc(p,n.encode()),i)
for n,val in [('strength',1),('soft',.5),('curl',0),('chaos',0),('stretch',0),('drift',0),('blocks',0),('chroma',0),('spectral',0),('seed',13),('aspect',1),('edgeMode',0),('plateDensity',4),('plateSpin',2),('frequencyMix',1),('frequencyDetail',0),('spectrumSize',2),('spectrumReverse',0)]:
 u1f(loc(p,n.encode()),val)
bind_base(0,0,8,8,[255,0,0,255]*64);bind_base(1,1,8,8,[0,0,255,255]*64)
bind_base(2,2,1,1,[128,128,0,255]);bind_base(3,3,1,1,[128,128,0,255])
tiles=[]
for y in range(8):
 for x in range(8):
  f=4*(y//2)+(x//2);tiles.extend([f*16,255-f*16,30,255])
bind_base(4,6,8,8,tiles)
def base_sample(mode,t,reverse=0):
 u1f(loc(p,b'mode'),mode);u1f(loc(p,b't'),t);u1f(loc(p,b'spectrumReverse'),reverse);draw(4,0,6);pix=(C.c_ubyte*4)();read(4,4,1,1,0x1908,0x1401,pix);assert err()==0;return tuple(pix)[:3]
assert all(abs(a-b)<=2 for a,b in zip(base_sample(6,.5),(120,135,30)))
assert all(abs(a-b)<=2 for a,b in zip(base_sample(6,.25,1),(180,75,30)))
for mode in [0,1,2,3,4,5,6]:
 assert base_sample(mode,0)==(255,0,0) and base_sample(mode,1)==(0,0,255),mode
print('PASS: Fourier GPU atlas sampling, reverse phase, and exact endpoints for all seven modes')
pattern=[]
for y in range(8):
 for x in range(8):
  pattern.extend([(x*91+y*37)%256,(x*27+y*121)%256,(x*111+y*17)%256,255])
bind_base(0,0,8,8,pattern);bind_base(1,1,8,8,pattern)
def base_pixels(mode,t):
 u1f(loc(p,b'mode'),mode);u1f(loc(p,b't'),t);draw(4,0,6);pix=(C.c_ubyte*256)();read(0,0,8,8,0x1908,0x1401,pix);assert err()==0;return list(pix)
raw=base_pixels(0,.37);plates=base_pixels(5,.37)
assert sum(abs(x-y) for x,y in zip(raw,plates))>100
bind_base(2,2,1,1,[200,128,0,255]);bind_base(3,3,1,1,[56,128,0,255])
base=base_pixels(0,.37);rank=base_pixels(4,.37)
assert sum(abs(x-y) for x,y in zip(base,rank))>100
print('PASS: Voronoi plate rotation and rank transport actually alter rendered pixels')

# The clock mask must drive actual regional time, not a color overlay.
bind_base(0,0,8,8,[255,0,0,255]*64);bind_base(1,1,8,8,[0,0,255,255]*64)
for n,val in [('maskMode',0),('maskClockMode',0),('maskAmount',1),('maskDensity',10),('maskDepth',3),('maskAngle',0),('maskOffset',0),('maskFeather',0),('maskInvert',0)]:
 u1f(loc(p,n.encode()),val)
def set_mask(name,val):u1f(loc(p,name.encode()),val)
unmasked=base_pixels(3,.5)
assert all(unmasked[i] in (127,128) for i in range(0,len(unmasked),4))
for mode in [1,2,3,4,5,6,7]:
 set_mask('maskMode',mode);masked=base_pixels(3,.5);reds=masked[0::4]
 assert max(reds)-min(reds)>100,(mode,reds)
 for morph in [0,1,2,3,4,5,6]:
  assert base_sample(morph,0)==(255,0,0) and base_sample(morph,1)==(0,0,255),(mode,morph)
print('PASS: seven procedural clock patterns alter regional time while all morph endpoints stay exact')
# Check GPU Hilbert phase against the exact recursive index at every 8x8 cell.
def hilbert(n,x,y):
 d=0;s=n//2
 while s:
  rx=1 if x&s else 0;ry=1 if y&s else 0
  d+=s*s*((3*rx)^ry)
  if not ry:
   if rx:x=n-1-x;y=n-1-y
   x,y=y,x
  s//=2
 return d
set_mask('maskMode',5);set_mask('maskClockMode',2)
pixels=base_pixels(3,.5)
for y in range(8):
 for x in range(8):
  m=hilbert(8,x,7-y)/63;expected=round(255*.5**(2**(4*(m-.5))))
  actual=pixels[(y*8+x)*4+2]
  assert abs(actual-expected)<=2,(x,y,actual,expected)
print('PASS: GPU Hilbert traversal matches all 64 exact lattice indices')
# A painted mask: low-value left, neutral center, high-value right.
paint=[]
for y in range(8):
 for x in range(8):
  val=0 if x<2 else 255 if x>=6 else 128
  paint.extend([val,val,val,255])
bind_base(5,7,8,8,paint)
set_mask('maskMode',9);set_mask('maskClockMode',0)
painted=base_pixels(3,.5)
for x in [0,1,3,4,6,7]:
 expected=(0,0,255) if x<2 else (255,0,0) if x>=6 else (128,0,128)
 actual=tuple(painted[(4*8+x)*4:(4*8+x)*4+3]);assert all(abs(a-b)<=2 for a,b in zip(actual,expected)),(x,actual,expected)
set_mask('maskInvert',1);swapped=base_pixels(3,.5)
assert swapped[0]==255 and swapped[7*4]==0
set_mask('maskInvert',0);set_mask('maskAmount',0);assert base_pixels(3,.5)==unmasked
print('PASS: painted low/high clocks, neutral preservation, invert and zero influence')
set_mask('maskAmount',1)
clock_samples=[]
for clock in range(5):
 set_mask('maskClockMode',clock);pixels=base_pixels(3,.32);clock_samples.append(tuple(pixels))
assert len(set(clock_samples))==5
print('PASS: five distinct clock behaviors')

luma=[]
for y in range(8):
 for x in range(8):
  val=0 if x<4 else 255
  luma.extend([val,val,val,255])
bind_base(0,0,8,8,luma)
set_mask('maskMode',8);set_mask('maskClockMode',0);set_mask('maskAmount',1)
luma_pix=base_pixels(3,.5)
assert tuple(luma_pix[0:3])==(0,0,255)
assert tuple(luma_pix[7*4:7*4+3])==(255,255,255)
print('PASS: source luminance gates dark and bright areas independently')


# The optional neural lab shader shares the true clock functions but samples all RIFE slices spatially.
p=programs['neuralAtlasBody'];use(p)
a=al(p,b'p');ea(a);ap(a,2,0x1406,0,0,None)
for n,i in [('a',0),('b',1),('fa',2),('fb',3),('spectrumAtlas',6),('paintMask',7)]:u1i(loc(p,n.encode()),i)
for n,val in [('mode',7),('curl',0),('chaos',0),('stretch',0),('drift',0),('blocks',0),('chroma',0),('spectral',0),('seed',13),('aspect',1),('edgeMode',0),('maskMode',0),('maskAmount',1),('maskClockMode',0),('maskDensity',10),('maskDepth',3),('maskAngle',0),('maskOffset',0),('maskFeather',0),('maskInvert',0),('nCount',3),('nCols',2),('nRows',2),('nTileW',8),('nTileH',8),('nGutter',2),('nReverse',0),('nTemporal',0)]:
 u1f(loc(p,n.encode()),val)
# 8x8 interiors plus two-pixel gutters, fourth slot intentionally hostile.
labcolors=[(0,0,255),(0,255,0),(255,0,0),(255,255,0)]
labatlas=[]
for y in range(24):
 for x in range(24):labatlas.extend([*labcolors[(y//12)*2+x//12],255])
bind_base(0,0,8,8,[40,20,10,255]*64);bind_base(1,1,8,8,[120,100,80,255]*64)
bind_base(4,6,24,24,labatlas)
def lab_pixels(t):
 u1f(loc(p,b't'),t);draw(4,0,6);pix=(C.c_ubyte*256)();read(0,0,8,8,0x1908,0x1401,pix);assert err()==0;return list(pix)
def lab_uniform(t,rgb):
 pixels=lab_pixels(t);assert all(tuple(pixels[i:i+3])==rgb for i in range(0,256,4)),(t,pixels[:24],rgb)
for t,rgb in [(.25,labcolors[0]),(.5,labcolors[1]),(.75,labcolors[2])]:lab_uniform(t,rgb)
set_mask('nReverse',1);lab_uniform(.25,labcolors[2]);lab_uniform(.75,labcolors[0]);set_mask('nReverse',0)
print('PASS: Neural Lab exact samples, reverse reuse, and zero color bleed across all 64 output pixels')
# Red leads toward the later red tile; blue trails toward the earlier blue tile.
set_mask('nTemporal',.25);lab_uniform(.5,(255,255,255));set_mask('nTemporal',0)
# Halfway between green and red is a linear-light blend, not a muddy 128.
labpix=lab_pixels(.625);assert all(abs(labpix[i]-188)<=1 for i in [0,1])
print('PASS: true channel-specific neural time dispersion and linear-light in-between blending')
# Local clock samples exact full-resolution endpoints, even with spatial abuse and temporal dispersion.
set_mask('maskMode',5);set_mask('nTemporal',.22);set_mask('curl',.8);set_mask('chroma',.6);set_mask('spectral',.5)
lab_uniform(0,(40,20,10));lab_uniform(1,(120,100,80))
masked=lab_pixels(.5);colors={tuple(masked[i:i+3]) for i in range(0,256,4)}
assert (40,20,10) in colors and (120,100,80) in colors,colors
# Painted low/high/neutral regions use the real atlas, not ordinary endpoint crossfade.
set_mask('maskMode',9);set_mask('nTemporal',0);set_mask('curl',0);set_mask('chroma',0);set_mask('spectral',0)
bind_base(5,7,8,8,paint)
painted=lab_pixels(.5)
assert tuple(painted[:3])==(120,100,80) and tuple(painted[7*4:7*4+3])==(40,20,10)
assert tuple(painted[3*4:3*4+3])==(0,255,0)
print('PASS: Hilbert and painted clocks route real RIFE slice times and preserve exact local/global endpoints')


# 8-pixel moving stripe: true halfway frame should shift exactly one pixel, not double-expose.
# Three key samples: endpoint A (x=1,2), interior (x=3,4), endpoint B (x=5,6).
def stripe(start):
 return [c for y in range(8) for x in range(8) for c in ([255,255,255,255] if start<=x<start+2 else [0,0,0,255])]
bind_base(0,0,8,8,stripe(1));bind_base(1,1,8,8,stripe(5))
tile=[]
for y in range(12):
 for x in range(12):
  j=min(7,max(0,x-2));tile.extend([255,255,255,255] if 3<=j<5 else [0,0,0,255])
bind_base(4,6,12,12,tile)
# Synthetic constant 2px forward and backward displacement in both motion intervals.
# Each 1x1 field has a one-pixel gutter; two intervals are neighboring 3x3 cells.
bind_base(2,2,6,3,[255,128,1,128]*18)
for n,val in [('maskMode',0),('maskAmount',0),('curl',0),('chaos',0),('stretch',0),('drift',0),('blocks',0),('chroma',0),('spectral',0),('nTemporal',0),('nCount',1),('nCols',1),('nRows',1),('nTileW',8),('nTileH',8),('nGutter',2),('nReverse',0),('nFlowGrid',1),('nFlowGutter',1),('nFlowCols',2),('nFlowRows',1),('nFlowRange',.25),('edgeMode',0),('nMotion',0)]:set_mask(n,val)
target=stripe(2)
blend=lab_pixels(.25)
set_mask('nMotion',1)
warped=lab_pixels(.25)
def mse(p,target):return sum((p[i]-target[i])**2 for i in range(0,len(p),4))/64
assert mse(warped,target)<mse(blend,target)*.1,(mse(warped,target),mse(blend,target),warped[0:32])
assert lab_pixels(0)==stripe(1) and lab_pixels(.5)==stripe(3) and lab_pixels(1)==stripe(5)
# Reverse atlas indices and swap the displacement directions, without negating them.
bind_base(0,0,8,8,stripe(5));bind_base(1,1,8,8,stripe(1));set_mask('nReverse',1)
assert lab_pixels(.75)==warped
print('PASS: micro-warp GPU reduces moving-stripe midpoint MSE from',round(mse(blend,target),2),'to',round(mse(warped,target),2),'; exact samples and reversed playback preserved')

# Crisp reconstruction must not leak unrelated neighbors across atlas tiles.
for n,val in [('nReverse',0),('nMotion',0),('maskMode',0),('nCount',3),('nCols',2),('nRows',2),('nTileW',8),('nTileH',8),('nCrisp',1),('nDetail',0)]:set_mask(n,val)
bind_base(4,6,24,24,labatlas)
for t,rgb in [(.25,labcolors[0]),(.5,labcolors[1]),(.75,labcolors[2])]:lab_uniform(t,rgb)
# A 4px interior upscaled to 8px has a demonstrably sharper edge.
for n,val in [('nCount',1),('nCols',1),('nRows',1),('nTileW',4),('nTileH',4),('nCrisp',0)]:set_mask(n,val)
edge=[c for y in range(8) for x in range(8) for c in ([0,0,0,255] if x<4 else [255,255,255,255])]
bind_base(4,6,8,8,edge)
linear=lab_pixels(.5);set_mask('nCrisp',1);crisp=lab_pixels(.5)
assert crisp[16]-crisp[12]>linear[16]-linear[12],(linear[:32],crisp[:32])
print('PASS: cubic reconstruction sharpens an upscaled edge while isolating each atlas tile')

# Recover aligned fine detail from originals without modifying actual keyframes.
def graystripes(lo,hi):
 return [c for y in range(8) for x in range(8) for c in ([lo,lo,lo,255] if x%2==0 else [hi,hi,hi,255])]
original=graystripes(100,156)
bind_base(0,0,8,8,original);bind_base(1,1,8,8,original)
bind_base(4,6,8,8,[128,128,128,255]*64)
bind_base(3,3,6,6,[128,128,128,128]*36)
for n,val in [('nCrisp',0),('nDetail',1),('nEndpointW',8),('nEndpointH',8),('nTransportGrid',1),('nTransportGutter',1),('nTransportCols',2),('nTransportRows',2),('nTransportRange',.125),('edgeMode',2)]:set_mask(n,val)
restored=lab_pixels(.5)
assert min(restored[::4])<124 and max(restored[::4])>132,restored[:32]
assert lab_pixels(0)==original and lab_pixels(1)==original
set_mask('nReverse',1);assert lab_pixels(.5)==restored;set_mask('nReverse',0)
# Both tracked originals shift a pixel, reversing the recovered stripe phase.
bind_base(3,3,6,6,[c for y in range(6) for x in range(6) for c in ([1,128,255,128] if y<3 and x>=3 else [128,128,128,128])])
shifted=lab_pixels(.5)
assert (restored[8]-128)*(shifted[8]-128)<0,(restored[:32],shifted[:32])
set_mask('nReverse',1);assert lab_pixels(.5)==shifted;set_mask('nReverse',0)
# Grossly unrelated color should reject the endpoint details.
magenta=[c for y in range(8) for x in range(8) for c in ([200,0,200,255] if x%2==0 else [255,0,255,255])]
bind_base(0,0,8,8,magenta);bind_base(1,1,8,8,magenta)
lab_uniform(.5,(128,128,128))
print('PASS: texture recovery follows transported motion in both directions, preserves originals and rejects unrelated colors')
