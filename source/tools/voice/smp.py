import sys; E = sys.argv[1] if len(sys.argv) > 1 else ''
REF = {'A': ('des/A12.wav', 'A'), 'C': ('des/C01.wav', 'C'), 'D': ('des/D12.wav', 'D')}
L = [('A', '', '欸，冠廷又自己切進去了，後面都沒有人跟耶。'), ('C', '', '齁，好歹也等一下隊友嘛。'), ('D', '', '可是他有進啊，你還要唸他喔？'), ('C', '', '進了就算了啦，沒進我一定罵。'), ('A', '', '哈哈，你這樣很現實耶。'),
 ('A', '有點激動，聲音變大', '欸欸欸，子恆那邊沒有人顧，他是空的！'), ('A', '很興奮，大喊', '進了進了！三分！也太準了吧！'), ('D', '', '我就說吧，不要放他空檔，你們都不聽。'), ('C', '', '好啦好啦，妳最厲害。')]
if __name__ == '__main__':
    import soundfile as sf; from design import ROLE
    if E == 'v':
        from vx import *; m = load(); T = {k: ROLE[k][1] for k in REF}
        for i, (w, st, t) in enumerate(L): y = say(m, (f'({st})' if st else '') + t, seed=11 + i, reference_wav_path=REF[w][0]); sf.write(f'smp/v{i}.wav', y, SR); print(i, round(len(y) / SR, 2), round(say.t, 1), flush=True)
    if E == 'b':
        from bmq import *; m = load(); C = {k: spk(v[0]) for k, v in REF.items()}
        for i, (w, st, t) in enumerate(L): y = say(m, t, C[w], seed=11 + i); sf.write(f'smp/b{i}.wav', y, SR); print(i, round(len(y) / SR, 2), round(say.t, 1), flush=True)
