# 嘴型表：每個國字的母音（大寫＝閉唇音開頭 ㄅㄆㄇㄈ）→ game/src/vismap.json   用 tts 的 venv 執行
import json, re; from pypinyin import pinyin, Style
G = '/home/claude/work/game/src/'; txt = json.dumps(json.load(open(G + 'voice.json')), ensure_ascii=False) + open(G + 'roster.js').read() + open('/home/claude/work/voice/talk.py').read(); chars = sorted(set(re.findall(r'[\u4e00-\u9fff]', txt)))
def vis(c):
    ini = pinyin(c, style=Style.INITIALS, strict=True)[0][0]; f = pinyin(c, style=Style.FINALS, strict=True)[0][0]
    if f in ('a', 'ia', 'ua', 'an', 'ian', 'uan', 'ang', 'iang', 'uang', 'ai', 'uai'): r = 'a'
    elif f in ('ao', 'iao', 'o', 'uo', 'ou', 'ong', 'iong'): r = 'o'
    elif f in ('i', 'in', 'ing', '-i'): r = 'i'
    elif f == 'u': r = 'u'
    elif f in ('v', 'ü', 'iu', 'iou', 'vn', 'ün', 'van', 'üan'): r = 'v'
    else: r = 'e'
    return r.upper() if ini in ('b', 'p', 'm', 'f') else r
M = {}
for c in chars: M.setdefault(vis(c), []).append(c)
json.dump({k: ''.join(x) for k, x in M.items()}, open(G + 'vismap.json', 'w'), ensure_ascii=False, separators=(',', ':')); print(len(chars), {k: len(x) for k, x in M.items()})
