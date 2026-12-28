#!/bin/bash
# 一位球員從頭做到底：one.sh 名字 3D檔 底子 身高 頭高 [鞋底色]
set -e; n=$1; W=/tmp/cty; P=/home/claude/work/forge/people; mkdir -p $W/w/$n $W/s/$n
[ -n "$SKIPLOW" ] || blender -b -t 2 --factory-startup --python-exit-code 1 -P $P/headlow.py -- $W/f/lm.json $n $2 $W/w/$n $5 2>&1 | grep "臉重\|^OK\|Error"
cd $P; python3 headjoin.py $W/f/lm.json $n $W/w/$n $W/don/$3 $4 $W/s/$n $6; node mk.mjs make $W/s/$n $W/assets/$n.bin; python3 faceconv.py $W/s/$n/lm.json $n | tail -1 | cut -c1-200
cd $W/src; node tools/athletes/io.mjs extract $W/out/$n $n > $W/out/$n.log; python3 - "$n" <<'P'
import json,sys; n=sys.argv[1]; f=f'/tmp/cty/out/{n}/rig.json'; r=json.load(open(f)); r['tint']=json.load(open(f'/tmp/cty/s/{n}/tint.json')); json.dump(r,open(f,'w')); print('headScale',round(r['headScale'],3))
P
blender -t 2 -b --factory-startup --python-exit-code 1 -P tools/athletes/hu.py -- $W/out/$n --grade >> $W/out/$n.log 2>&1 || { tail -12 $W/out/$n.log; exit 1; }
node tools/athletes/io.mjs pack $W/out/$n $n | tail -1 | cut -c1-300; ls -la $W/assets/pro_$n.bin | awk '{print $5,$9}'
