cd /home/claude/work/game/test && timeout 550 python3 evfilm.py tip /tmp/ev_tip.jpg 0 1 110 26 18 ${1:-4.6} ${2:-9} ${3:-28} 2>&1 | grep "^\[\|PAGEERR" | grep -v agent; python3 - <<'PY'
from PIL import Image
im=Image.open('/tmp/ev_tip.jpg'); w,h=im.size; n=18; c=w//n
R=Image.new('RGB',(c*6,h*3))
for i in range(18): R.paste(im.crop((i*c,0,(i+1)*c,h)),((i%6)*c,(i//6)*h))
R.save('/tmp/ev_tip2.jpg',quality=85)
PY
