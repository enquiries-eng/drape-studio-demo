"""Prepare CC0 MakeHuman asset data; no MakeHuman program code is used.
Run: python3 scripts/prepare-human.py /path/to/makehuman
"""
from pathlib import Path
import sys,json,base64,struct
import numpy as np
source=Path(sys.argv[1]);data=source/'makehuman/data'
vertices=[];faces=[];groups={};group=''
for line in (data/'3dobjs/base.obj').read_text().splitlines():
    s=line.split()
    if not s:continue
    if s[0]=='v':vertices.append(list(map(float,s[1:4])))
    elif s[0]=='g':group=s[1]
    elif s[0]=='f':
        face=[int(v.split('/')[0])-1 for v in s[1:]]
        groups.setdefault(group,set()).update(face)
        if group=='body':faces.append(face)
ids=sorted(groups['body']);remap={v:i for i,v in enumerate(ids)}
indices=[]
for face in faces:
    for i in range(1,len(face)-1):indices.extend(remap[j] for j in [face[0],face[i],face[i+1]])
weights=json.loads((data/'rigs/default_weights.mhw').read_text())['weights']
region=np.zeros((len(vertices),5))
for name,values in weights.items():
    col=None
    if name.startswith(('upperarm','lowerarm','wrist','finger','metacarpal','shoulder')):col=0 if name.endswith('.L') else 1
    elif name.startswith(('upperleg','lowerleg','foot','toe')):col=2 if name.endswith('.L') else 3
    elif name.startswith(('head','jaw','neck','eye','oculi','orbicularis','oris','levator','risorius','tongue','special')):col=4
    if col is not None:
        for i,w in values:region[i,col]+=w
region=np.clip(region,0,1)
encoded=lambda a:base64.b64encode(a.tobytes()).decode()
result={'source':'MakeHuman hm08, CC0','scale':10000,'indices':encoded(np.array(indices,dtype='<u2')),'regions':encoded(np.round(region[ids]*255).astype('uint8')),'models':{}}
for sex,height in [('female',1.76),('male',1.78)]:
    p=np.array(vertices,dtype=float)
    targets=[(ancestry+'-'+sex+'-young',1/3) for ancestry in ['african','asian','caucasian']]+[('universal-'+sex+'-young-averagemuscle-averageweight',1)]
    for name,weight in targets:
        for line in (data/'targets/macrodetails'/f'{name}.target').read_text().splitlines():
            s=line.split()
            if s and not s[0].startswith('#'):p[int(s[0])]+=np.array(list(map(float,s[1:4])))*weight
    floor=p[ids,1].min();h=p[ids,1].max()-floor;p[:,1]-=floor;p*=height/h;p[:,2]-=.05
    joint=lambda name:p[list(groups[name])].mean(axis=0)
    # Relax the supplied A-pose into a standing fitting pose, using asset weights.
    posed=p.copy()
    for side,col in [(1,0),(-1,1)]:
        pivot=joint('joint-'+('l' if side==1 else 'r')+'-shoulder')
        angle=-side*np.deg2rad(26);c,s=np.cos(angle),np.sin(angle)
        rot=np.array([[c,-s,0],[s,c,0],[0,0,1]])
        transformed=(p-pivot)@rot.T+pivot
        # The original hands are held forward; retain a small natural bend.
        transformed[:,2]-=np.clip((pivot[1]-p[:,1])/.36,0,1)*.08
        posed+=(transformed-p)*region[:,col,None]
    for side,col in [(1,2),(-1,3)]:
        legShift=side*(.025+.08*np.clip((.92-p[:,1])/.84,0,1))
        posed[:,0]-=legShift*region[:,col]
    result['models'][sex]={'height':height,'positions':encoded(np.round(posed[ids]*10000).astype('<i2')),'eyes':[np.round(joint('joint-l-eye'),5).tolist(),np.round(joint('joint-r-eye'),5).tolist()]}
Path('src/human-data.json').write_text(json.dumps(result,separators=(',',':'))+'\n')
Path('public/licenses').mkdir(parents=True,exist_ok=True)
Path('public/licenses/MakeHuman-CC0.txt').write_text((source/'LICENSE.ASSETS.md').read_text())
print('Prepared',len(ids),'vertices,',len(indices)//3,'triangles; asset bytes',Path('src/human-data.json').stat().st_size)
