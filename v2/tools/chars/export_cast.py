# 主播（Meshy 直接生成穿西裝的人）：不做隊服遮罩，臉放更大，手指拆開
from export import *
if __name__ == '__main__':
    for n in sys.argv[1:]: export(n, f'/home/claude/work/chars/texsrc/{n}', uniform=False, l0=14000, l1=4500, S=1024, face=float(os.environ.get('FACE', '2.7')), nofing=False, q=86)
