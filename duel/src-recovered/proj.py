import math, numpy as np
def make_cam(aspect):
    fov=30+max(0,1-aspect)*32 if aspect<1.2 else 30
    X=math.tan(math.radians(fov)/2)
    V=max(6.1/(X*aspect),6.3/X) if aspect<1.2 else math.hypot(19.5,11.5)*1.42
    base=np.array([0,19.5,11.5]);pos=base/np.linalg.norm(base)*V
    look=np.array([0,-0.2,0.6]);up=np.array([0,1,0.])
    f=look-pos;f/=np.linalg.norm(f);r=np.cross(f,up);r/=np.linalg.norm(r);u=np.cross(r,f)
    return dict(pos=pos,f=f,r=r,u=u,t=math.tan(math.radians(fov)/2),a=aspect)
def project(cam,p):
    d=np.array(p,float)-cam['pos'];z=d@cam['f'];x=d@cam['r'];y=d@cam['u']
    return (x/(z*cam['t']*cam['a']), y/(z*cam['t']))   # NDC
def to_px(ndc,rect):
    x0,y0,w,h=rect; return (x0+(ndc[0]+1)/2*w, y0+(1-ndc[1])/2*h)
def unproject_plane(cam,ndc,h):
    # ray through ndc, intersect plane y=h
    d=cam['f']+cam['r']*ndc[0]*cam['t']*cam['a']+cam['u']*ndc[1]*cam['t']
    t=(h-cam['pos'][1])/d[1]; p=cam['pos']+d*t; return p
