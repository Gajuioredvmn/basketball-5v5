import torch, time, soundfile as sf, sys, json
from qwen_tts import Qwen3TTSModel
torch.set_num_threads(2); m = Qwen3TTSModel.from_pretrained('vd', device_map='cpu', dtype=torch.bfloat16)
T = '好，陈冠廷运球过半场，交给右侧的林子恒。林子恒三分线外，出手——进啦！！！三分球进啦！！林子恒，太神啦！全场都站起来了！'
V = {
 'A': '台湾体育电视台的男主播，三十多岁，台湾国语口音，声音明亮有穿透力，正在现场直播篮球比赛。一开始用轻快紧凑的语速描述比赛，球进的那一刻情绪瞬间爆发，拉高音调放声大喊，兴奋到破音，充满感染力。',
 'B': '资深的男性篮球转播员，四十五岁，台湾口音，声音浑厚带一点沙哑，中气十足。平时沉稳有节奏地播报，关键时刻突然爆发怒吼，拉长音呐喊，霸气十足，情绪张力非常强。',
 'C': '二十五岁的年轻男主播，台湾国语口音，声音清亮有活力，像电竞赛事解说员一样热血。语速很快，越讲越激动，进球时疯狂尖叫欢呼，难以置信的语气。',
 'D': '三十岁的女性体育主播，台湾国语口音，声音清脆爽朗，充满热情。播报时节奏明快，进球瞬间兴奋地高喊，情绪非常激动，带着笑意与惊喜。'}
t=time.time(); w, sr = m.generate_voice_design(text=[T]*4, language=['Chinese']*4, instruct=list(V.values()), max_new_tokens=400)
print('batch', round(time.time()-t,1), 's', [round(len(x)/sr,1) for x in w], flush=True)
for k, x in zip(V, w): sf.write(f'cand_{k}.wav', x, sr)
