cd /home/claude/work/forge/people; cp /tmp/cty/assets/pro_n5.bin /home/claude/work/game/assets/pro_n5.bin
for n in ${@:-n1 n2 n3 n4 n6 n7 n8 n9 n10 y1 y2 y3 y4 y5 y6 y7 y8 y9 y10}; do python3 fade.py $n; [ $n = n8 ] || python3 hairs_ny.py $n; done 2>&1 | grep "髮束\|Error\|line "; cd /home/claude/work/game; node build.mjs | tail -1
