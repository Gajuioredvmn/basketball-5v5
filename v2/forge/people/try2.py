# 第二版：成年男性的骨架（眉骨、下顎、脖子）＋四個差很多的人；正面與斜面兩排
import re; src=open('/home/claude/work/forge/people/try1.py').read()
base={'head/head-age-decr|incr':.35,'forehead/forehead-nubian-decr|incr':-.4,'eyebrows/eyebrows-trans-backward|forward':.55,'neck/measure-neck-circ-decr|incr':.45,'head/head-back-scale-depth-decr|incr':-.25,'nose/nose-scale-depth-decr|incr':.25,'chin/chin-prominent-decr|incr':.3,'chin/chin-bones-decr|incr':.3}
who=[{'head/head-rectangular':.35,'head/head-scale-horiz-decr|incr':-.35,'nose/nose-scale-vert-decr|incr':.45,'nose/nose-width1-decr|incr':-.3,'eyes/*-eye-corner1-down|up':.3,'mouth/mouth-scale-horiz-decr|incr':.3},
 {'head/head-square':.35,'chin/chin-width-decr|incr':.6,'nose/nose-width2-decr|incr':.6,'nose/nose-flaring-decr|incr':.5,'mouth/mouth-lowerlip-volume-decr|incr':.6,'mouth/mouth-upperlip-volume-decr|incr':.4,'eyes/*-eye-scale-decr|incr':-.25,'neck/neck-scale-horiz-decr|incr':.4},
 {'head/head-oval':.5,'chin/chin-triangle':.4,'eyes/*-eye-scale-decr|incr':.35,'eyes/*-eye-height2-decr|incr':.35,'nose/nose-point-width-decr|incr':-.4,'cheek/*-cheek-volume-decr|incr':-.4,'mouth/mouth-scale-horiz-decr|incr':.15,'eyebrows/eyebrows-angle-down|up':.4},
 {'head/head-diamond':.45,'cheek/*-cheek-bones-decr|incr':.7,'cheek/*-cheek-volume-decr|incr':-.5,'chin/chin-height-decr|incr':.35,'eyes/*-eye-corner2-down|up':.5,'eyes/*-eye-height2-decr|incr':-.3,'nose/nose-hump-decr|incr':.6,'mouth/mouth-angles-down|up':-.4}]
src=re.sub(r"S=\[\{.*?\}\]\n","S=[{**base,**w} for w in who]\n",src,flags=re.S).replace("try1.png","try2.png")
exec(compile(src,'try2','exec'),{'base':base,'who':who,'__name__':'__main__'})
