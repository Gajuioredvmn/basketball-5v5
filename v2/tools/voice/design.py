try: from vx import *
except Exception: pass
ROLE = {
 'A': (['三十五歲台灣男生，台灣國語口音，跟朋友在客廳看球聊天，講話放鬆隨興，不是主播腔', '(A 35-year-old Taiwanese guy chatting casually with friends while watching a game at home, relaxed, conversational Taiwanese Mandarin accent, not a broadcaster)'],
       '欸你看喔，他每次都從右邊切，人家早就知道了啦，結果還是守不住，我真的覺得很好笑耶。'),
 'C': (['二十八歲台灣男生，聲音有點沙啞，台灣國語口音，愛開玩笑，跟朋友聊天，語氣很隨便', '(A 28-year-old Taiwanese guy with a slightly raspy voice, joking around with buddies, very casual Taiwanese Mandarin accent)'],
       '沒有啦，我跟你講，我以前打球也是這樣啊，跑兩趟就喘到不行，然後教練就一直罵一直罵。'),
 'D': (['三十歲台灣女生，台灣國語口音，跟朋友聊天，講話直接，語氣自然輕鬆，不是主播腔', '(A 30-year-old Taiwanese woman chatting with friends, blunt and funny, natural relaxed Taiwanese Mandarin accent, not a broadcaster)'],
       '不是啊，他旁邊明明就有人，傳一下會怎樣？每次都要自己來，自己來又不會進，我真的服了他。'),
}
if __name__ == '__main__':
    os.makedirs('des', exist_ok=True); t = time.time(); m = load(); print('載入', round(time.time() - t), m.sample_rate, flush=True)
    for s in range(1, 4):
        for r, (D, x) in ROLE.items():
            for i, d in enumerate(D):
                f = f'des/{r}{i}{s}.wav'
                if os.path.exists(f): continue
                y = say(m, (d if d[0] == '(' else f'({d})') + x, seed=s * 100 + i); sf.write(f, y, m.sample_rate); print(f, round(len(y) / m.sample_rate, 1), '秒', round(say.t, 1), flush=True)
