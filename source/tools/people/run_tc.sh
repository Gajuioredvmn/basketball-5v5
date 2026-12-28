cd /home/claude/work/forge/people; cp /tmp/cty/assets/pro_j4.bin /home/claude/work/game/assets/pro_j4.bin
for n in ${@:-j1 j2 j3 j5 j6 j7 j8 j9 j10}; do python3 fade.py $n; python3 hairs_tc.py $n; done 2>&1 | grep "髮束\|Error\|line "; cd /home/claude/work/game; node build.mjs | tail -1
