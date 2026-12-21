import json,subprocess,sys,math,os
def run(games,scale):
    r=subprocess.run(['node',''+__import__('os').path.dirname(__import__('os').path.abspath(__file__))+'/dungeon-sim.cjs',json.dumps({'scale':scale,'games':games})],capture_output=True,text=True)
    line=[l for l in r.stdout.splitlines() if l.startswith('{')][0]
    return json.loads(line)['games']
def wr(w,l,d=0):
    n=w+l+d; p=(w+d/2)/n; se=math.sqrt(max(p*(1-p),1e-9)/n); return p,1.96*se,n
if __name__=='__main__':
    exp=sys.argv[1]; N=int(sys.argv[2]); scale=float(sys.argv[3]); a,b=sys.argv[4],sys.argv[5]
    games=[]
    for i in range(N):
        games.append({'b0':a,'b1':b,'n0':3,'n1':3,'seed':1000+i,'tag':'ab'})
        games.append({'b0':b,'b1':a,'n0':3,'n1':3,'seed':1000+i,'mirror':True,'tag':'ba'})
    g=run(games,scale)
    wa=sum(1 for x in g if (x['tag']=='ab' and x['winner']==0) or (x['tag']=='ba' and x['winner']==1))
    wb=sum(1 for x in g if (x['tag']=='ab' and x['winner']==1) or (x['tag']=='ba' and x['winner']==0))
    d=len(g)-wa-wb
    p,ci,n=wr(wa,wb,d)
    print(f"{a} vs {b} scale {scale}: {a} gagne {wa}, {b} gagne {wb}, nuls/non finis {d} -> {p*100:.1f}% ±{ci*100:.1f} (n={n})")
