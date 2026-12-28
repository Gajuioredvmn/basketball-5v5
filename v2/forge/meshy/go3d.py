# 頭像 → 3D 頭（60,000 面、4K 貼圖）
import sys, json; from ms import create; ids=json.load(open('ids.json'))
for n in sys.argv[1:]: create(n+'_3d','image-to-3d','--input-task-id',ids[n+'_hd'],'--ai-model','latest','--enable-pbr','--remove-lighting','--should-remesh','--should-texture','--target-formats','glb','--target-polycount','60000','--texture-model','meshy-7','--texture-resolution','4k','--topology','triangle')
