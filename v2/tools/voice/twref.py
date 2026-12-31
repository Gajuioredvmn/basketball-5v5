from bmq import *; from design import ROLE; from smp import REF
m = load(); os.makedirs('twr', exist_ok=True)
for r, (f, _) in REF.items():
    c = spk(f)
    for s in (1, 2, 3): y = say(m, ROLE[r][1], c, seed=s); sf.write(f'twr/{r}{s}.wav', y, SR); print(r, s, round(len(y) / SR, 1), round(say.t), flush=True)
