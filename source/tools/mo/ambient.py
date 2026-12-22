# 場邊與情緒動作（N）：坐板凳、鼓掌、歡呼、抱怨、教練講話、啦啦隊跳舞、裁判手勢
from meshy_an import *
# 名稱: (檔案, 起秒, 迄秒, 坐姿)
MY = dict(sit1=('sitA', 0, 10.5, 1), sit2=('sitC', 0, None, 1), sitClap=('sitB', 0, None, 1), sitFist=('sitD', 0, None, 1), sitHand=('sitE', 0, None, 1), sitYell=('sitH', 0, None, 1), upClap=('sitF', 0, None, 1), upCheer=('sitG', 0, None, 1),
  cheer1=('chA', 0, None, 0), cheer2=('chB', 0, None, 0), cheer3=('chC', 0, None, 0), cheer4=('chD', 0, 9.2, 0), cheer5=('chE', 0, 8.9, 0), fist=('chF', 0, None, 0), clapRun=('chH', 0, 13.5, 0), flex=('chI', 0, None, 0), shrug=('shrug', 0, None, 0), headH=('head', 0, None, 0), dumb=('dumb', 0, None, 0))
MORE = dict(hip=('hip', 0, None, 0), breath=('breath', 0, None, 0), talk1=('coA', 0, 12, 0), talk2=('coB', 0, 12, 0), talk3=('coC', 0, 12, 0), angry=('coD', 0, 10, 0), chat=('coE', 0, 12, 0), id1=('idA', 0, 10, 0), id2=('idB', 0, 10, 0), id3=('idC', 0, 10, 0), dn1=('dnA', 0, 16, 0), dn2=('dnB', 0, 16, 0), dn3=('dnC', 0, 16, 0), dn4=('dnD', 0, 16, 0), dn5=('dnE', 0, 16, 0), dn6=('dnF', 0, 16, 0), jazz=('jazz', 0, 10, 0), sway=('sway', 0, 10, 0), flip=('flip', 0, None, 0), fun=('fun', 0, 14, 0), wave=('wave', 0, None, 0))
# Meshy 文字生成的場邊動作（t2m）：名稱: (檔案, 起秒, 迄秒, 坐姿)
GEN = dict(cArms=('cArms', 0, None, 0), cHips=('cHips', 0, None, 0), cClap=('cClap', .5, None, 0), cYell=('cYell', 0, None, 0), cCrouch=('cCrouch', 0, None, 0), cAngry=('cAngry', 0, None, 0), cFist=('cFist', .4, None, 0), cHead=('cHead', .2, None, 0), cBoard=('cBoard', 0, None, 0), cShout=('tc1p', 0, None, 0),
  rFoul=('rFoul', .7, 4.3, 0), rOut=('rOut', 0, 3.0, 0), rTravel=('rTravel', .7, None, 0), rThree=('rThree', .1, None, 0), rTwo=('rTwo', .5, None, 0), rToss=('rToss', 0, None, 0),
  bLean=('bLean', 0, None, 1), bBack=('bBack', 0, None, 1), bClap=('bClap', 0, None, 1), bTalk=('bTalk', 0, None, 1), bTowel=('bTowel', 0, None, 1), bDrink=('bDrink', 0, None, 1), bUp3=('bUp3', .7, None, 1), bUpA=('bUpA', .7, None, 1), bWave=('bWave', 1.5, None, 0),
  eThree=('eThree', 0, None, 0), eChest=('eChest', 0, None, 0), eFive=('eFive', 0, None, 0), eMad=('eMad', 0, None, 0), eRef=('eRef', 0, None, 0), eRun3=('eRun3', 0, None, 0), iRest1=('iRest1', 0, None, 0), iRest2=('iRest2', 0, None, 0), iTalk=('iTalk', 0, None, 0), iPost=('iPost', 0, None, 0),
  kIdle=('kIdle', 0, None, 0), kShake=('kShake', 0, None, 0), kJump=('kJump', .3, None, 0), kDef=('kDef', 0, None, 0), kRout1=('kRout1', 0, None, 0), kRout2=('kRout2', 0, None, 0), pKneel=('pKneel', 0, None, 0), pSit=('pSit', 0, None, 0), dType=('dType', 0, None, 1), dTalk=('dTalk', 0, None, 1))
REF = dict(sgTravel=(1.0, 5.4), sgHand=(9.4, 12.6), sgNo=(12.6, 15.3), sgThree=(16.2, 19.5), sgBlock=(19.4, 22.4), sgCharge=(22.4, 24.6))
DROP = ['angry', 'bWave', 'breath', 'chat', 'cheer3', 'clapRun', 'dn4', 'dn5', 'dumb', 'headH', 'iPost', 'iRest1', 'iRest2', 'iTalk', 'id3', 'jazz', 'sgNo', 'sgThree', 'sgTravel', 'shrug', 'sit1', 'sit2_', 'sitFist', 'sitHand', 'sitYell', 'sway', 'talk1', 'talk2', 'talk3', 'upCheer', 'upClap']   # 已被新動作取代、遊戲裡用不到的
def build(add, cmu, cal_of):
    for D_ in (MY, MORE, REF, GEN):
        for k in DROP: D_.pop(k, None)
    for n, (f, a, b, s) in {**MY, **MORE}.items():
        if not (os.path.exists(AN + f + '.glb') or os.path.exists(AN + f + '.npz')): print('缺', f); continue
        c, cal = load_my(f, 'ch1' if f[:2] == 'dn' or f in ('jazz', 'sway') else 'p3'); o = add(n, c, cal, int(a * 60), None if b is None else int(b * 60), sets='N', trim=1)
        if s: from build_db import ALL; ALL[-1]['x'] = dict(sit=round(float(np.percentile(o.hips[:, 1], 5)), 3))
    from t2m import load_t2
    for n, (f, a, b, s) in GEN.items():
        c, cal = load_t2(f); o = add(n, c, cal, int(a * 60), None if b is None else int(b * 60), sets='N', trim=1)
        if s: from build_db import ALL; ALL[-1]['x'] = dict(sit=round(float(np.percentile(o.hips[:, 1], 5)), 3))
    c = cmu('29_02'); cal = cal_of('29_02')
    for n, (a, b) in REF.items(): add(n, c, cal, int(a * 60), int(b * 60), sets='N')
