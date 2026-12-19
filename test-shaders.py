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
for name in ['frag','feedbackFrag']:
 s=re.search(r'const '+name+r'=`([\s\S]+?)`;',h).group(1);fs=shader(0x8B30,s,name);p=createProgram();attach(p,v);attach(p,fs);link(p);ok=I();getp(p,0x8B82,C.byref(ok))
 if not ok.value:
  info=C.create_string_buffer(4096);logp(p,4096,None,info);raise RuntimeError(name+' link: '+info.value.decode())
 print('PASS:',name,'GLES2 compile + link')
use=bind(G,'glUseProgram',None,[U]);use(p)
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
