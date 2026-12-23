# 啦啦隊（Meshy 直接生成、光頭——頭髮另外長）：不做隊服遮罩、不拆手指（手上拿彩球）
from export import *
if __name__ == '__main__':
    for n in sys.argv[1:]: export(n, f'/home/claude/work/chars/texsrc/{n}', uniform=False, l0=11000, l1=3600, S=1024, face=float(os.environ.get('FACE', '2.4')), nofing=True, q=84)
