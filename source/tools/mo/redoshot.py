# 只重做 20 位球員的投籃（定點、急停、左右移動、後撤步、後仰、轉身、罰球）：python3 redoshot.py [write]   其他沿用 /tmp/all2.pkl
import sys, pickle, time; sys.path.insert(0, '/home/claude/work/mo'); import build_db, sig
t = time.time(); ALL = build_db.ALL; ALL[:] = pickle.load(open('/tmp/all2.pkl', 'rb')); n0 = len(ALL); names = {q['name']: i for i, q in enumerate(ALL)}
for q, (num, (base, S)) in enumerate(sig.FORM.items()):
    for tag, b, mv in (('j', base, False), ('p', sig.PULL[num], True), ('l', 'js5', True), ('r', 'js6', True), ('b', 'gs1', True), ('f', 'gs5', True), ('t', 'gs4', True)): sig.jump(ALL, num, b, f'{tag}{num}', S, mv)
    F = dict(S); F.pop('legs', None); F.update(lean=0, turn=min(6, S.get('turn', 6)), rel=0, hold=min(3, S.get('hold', 0)), sway=0); sig.jump(ALL, num, sig.FTB[q % 4], f'h{num}', F)
new = ALL[n0:]; del ALL[n0:]; k = 0
for q in new:
    if q['name'] in names: ALL[names[q['name']]] = q; k += 1
    else: names[q['name']] = len(ALL); ALL.append(q); print('新增', q['name'])
print('換掉', k, '段'); pickle.dump(ALL, open('/tmp/all2.pkl', 'wb')); 'write' in sys.argv and (build_db.extra(), build_db.write()); print(round(time.time() - t, 1), '秒')
