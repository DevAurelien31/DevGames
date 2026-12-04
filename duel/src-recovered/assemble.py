import sys,os
d='/home/claude/cc'
def rd(n): return open(f'{d}/{n}',encoding='utf8').read()
main=rd(sys.argv[1] if len(sys.argv)>1 else 'main.pretty.js')
out=rd('raw_head.txt')+'<style>'+rd('raw_style.txt')+rd('raw_mid1.txt')+'<script id="aiw" type="text/plain">'+rd('raw_aiw.txt')+rd('raw_mid2.txt')+'<script>'+rd('raw_hook.txt')+rd('raw_mid3.txt')+'<script>'+main.replace('</script','<\\/script')+rd('raw_mid4.txt')+'<script>'+rd('raw_tail.txt')+rd('raw_end.txt')
dest=sys.argv[2] if len(sys.argv)>2 else f'{d}/out/3d/index.html'
os.makedirs(os.path.dirname(dest),exist_ok=True); open(dest,'w',encoding='utf8').write(out); print('écrit',dest,len(out))
