# 第三版：眉骨收斂、頭頂改圓、五官拉開；加眼球虹膜和膚色，正面＋斜面
import re; src=open('/home/claude/work/forge/people/try1.py').read()
base={'head/head-age-decr|incr':.22,'forehead/forehead-nubian-decr|incr':.10,'eyebrows/eyebrows-trans-backward|forward':.18,'head/head-oval':.30,'neck/measure-neck-circ-decr|incr':.55,'nose/nose-scale-depth-decr|incr':.20,'chin/chin-prominent-decr|incr':.35,'chin/chin-bones-decr|incr':.35,'head/head-scale-vert-decr|incr':-.18,'eyes/*-eye-scale-decr|incr':.30,'mouth/mouth-scale-horiz-decr|incr':.45,'mouth/mouth-lowerlip-volume-decr|incr':.45,'mouth/mouth-upperlip-volume-decr|incr':.30,'nose/nose-scale-horiz-decr|incr':.20}
def add(a,b):
    o=dict(a)
    for k,v in b.items(): o[k]=max(-1,min(1,o.get(k,0)+v))
    return o
who=[{'head/head-scale-horiz-decr|incr':-.40,'nose/nose-scale-vert-decr|incr':.40,'nose/nose-width1-decr|incr':-.4,'eyes/*-eye-corner1-down|up':.4,'chin/chin-width-decr|incr':-.3,'chin/chin-height-decr|incr':.3,'ears/*-ear-wing-decr|incr':-.4},
 {'head/head-square':.45,'chin/chin-width-decr|incr':.7,'nose/nose-width2-decr|incr':.6,'nose/nose-flaring-decr|incr':.6,'mouth/mouth-lowerlip-volume-decr|incr':.5,'eyes/*-eye-scale-decr|incr':-.35,'neck/neck-scale-horiz-decr|incr':.5,'head/head-fat-decr|incr':.35,'eyebrows/eyebrows-trans-down|up':-.3},
 {'chin/chin-triangle':.45,'eyes/*-eye-scale-decr|incr':.30,'eyes/*-eye-height2-decr|incr':.5,'eyes/*-eye-eyefold-down|up':.5,'nose/nose-point-width-decr|incr':-.5,'nose/nose-curve-concave|convex':-.3,'cheek/*-cheek-volume-decr|incr':-.45,'eyebrows/eyebrows-angle-down|up':.4,'mouth/mouth-cupidsbow-decr|incr':.5},
 {'head/head-diamond':.5,'cheek/*-cheek-bones-decr|incr':.8,'cheek/*-cheek-volume-decr|incr':-.7,'chin/chin-height-decr|incr':.45,'eyes/*-eye-corner2-down|up':.6,'eyes/*-eye-height2-decr|incr':-.35,'nose/nose-hump-decr|incr':.7,'mouth/mouth-angles-down|up':-.4,'head/head-age-decr|incr':.25,'ears/*-ear-scale-decr|incr':.4}]
src=re.sub(r"S=\[\{.*?\}\]\n","S=[add(base,w) for w in who]\n",src,flags=re.S).replace("try1.png","try3.png").replace("cycles.samples=24","cycles.samples=14")
exec(compile(src,'try3','exec'),{'base':base,'who':who,'add':add,'__name__':'__main__'})
