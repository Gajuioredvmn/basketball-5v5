#!/bin/bash
cd /home/claude/work/forge/people; G=/home/claude/ext/meshywork/t2/dl
while read n d h hh sole; do echo "== $n $(date +%T)"; ./one.sh $n $G/${n}_3d/model.glb $d $h $hh $sole; done <<'T'
n1 q2 1.87 .237 d4a017
n2 p5 1.93 .241 d4a017
n3 q4 1.95 .244 1c1c1c
n4 q7 2.06 .260 eeeeee
n5 c2 2.14 .272 d4a017
n6 q1 1.77 .227 e0b030
n7 p3 1.90 .238 eeeeee
n8 p6 1.99 .250 d4a017
n9 p8 2.07 .260 1c1c1c
n10 c1 2.09 .266 d4a017
y1 p2 1.88 .238 1b7a3e
y2 p4 1.92 .242 eeeeee
y3 q6 2.00 .250 1b7a3e
y4 q8 2.10 .264 eeeeee
y5 k1 2.18 .284 1b7a3e
y6 p1 1.82 .231 2fa35a
y7 q3 1.90 .240 eeeeee
y8 q5 1.98 .249 1b7a3e
y9 p7 2.08 .260 eeeeee
y10 k2 2.13 .268 1b7a3e
T
echo ALLN
