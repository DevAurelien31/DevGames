import sys,json,math
sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from dungeon_sim_exp import run,wr
name=sys.argv[1]; N=int(sys.argv[2]); scale=float(sys.argv[3]); lvl=sys.argv[4]
B={'mana1':{'mana':1},'mana2':{'mana':2},'hp1':{'hp':1},'hp2':{'hp':2},'unit1':None}[name]
games=[]
for i in range(N):
    for side in (0,1):
        g={'b0':lvl,'b1':lvl,'n0':3,'n1':3,'seed':2000+i,'same':True,'tag':str(side)}
        if B is None: g['extra']=1; g['extraSide']=side
        else: g['bonus']=[B if side==0 else None, B if side==1 else None]
        games.append(g)
r=run(games,scale)
w=sum(1 for x in r if x['winner']==int(x['tag'])); l=sum(1 for x in r if x['winner']==1-int(x['tag'])); d=len(r)-w-l
p,ci,n=wr(w,l,d)
el=400*math.log10(p/(1-p)) if 0<p<1 else float('inf')
print(f"bonus {name} ({lvl}, scale {scale}): avantage gagne {w}, perd {l}, nuls {d} -> {p*100:.1f}% ±{ci*100:.1f} (n={n}) ~ {el:+.0f} Elo")
