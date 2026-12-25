"""Check the bending plane of each working arm during the overhead finish.

This is a regression test for the two dunk drills. The directions are in
the moving thorax frame. The elbow guide is not a medical joint limit.
Run verify_library.py alongside this test for hand and rim clearances.
"""
import csv
import json
from pathlib import Path
import sys
import numpy as np


def unit(v):
    return v / np.maximum(1.e-9, np.linalg.norm(v, axis=-1, keepdims=True))


def dot(x, y):
    return np.sum(x*y, axis=-1)


def degrees(cosine):
    return np.degrees(np.arccos(cosine.clip(-1., 1.)))


def inspect(root, player, key):
    rig = root / player / ('rig.json' if player == 'k2' else 'fitted.json')
    joints = np.array(json.loads(rig.read_text())['jp'])[:14]
    base = root / 'clips' / player / key
    mark = json.loads(base.with_suffix('.json').read_text())
    t = mark['release']
    data = np.fromfile(base.with_suffix('.f32'), '<f4').reshape(-1, 841)
    if t < 5 or t + 2 >= len(data) or not np.isfinite(data).all():
        raise ValueError(f'{player} {key} invalid release or pose')
    mats = data[:, :832].reshape(-1, 52, 4, 4).transpose(0, 1, 3, 2)
    world = np.einsum('tbxy,by->tbx', mats[:, :14], np.c_[joints, np.ones(14)])[:, :, :3]
    chest = (world - world[:, 3:4]) @ mats[:, 3, :3, :3]
    arms = [7, 11]
    if key == 'tom':
        ball = data[t-2, 837:840]
        arms = [min(arms, key=lambda j: np.linalg.norm(world[t-2, j+2] - ball))]
    for j in arms:
        shoulder, elbow, wrist = chest[:, j:j+3].transpose(1, 0, 2)
        axis = unit(wrist - shoulder)
        upper = unit(elbow - shoulder)
        forearm = unit(wrist - elbow)
        pole = unit(upper - axis * dot(axis, upper)[:, None])
        flexion = degrees(dot(upper, forearm))
        change = degrees(dot(pole[:-1], pole[1:]))
        for f in range(t-4, t+2):
            # A near-extended arm has no reliable bend direction.
            valid = flexion[f] > 3.
            outside = pole[f, 0] * (1 if j == 7 else -1)
            forward = pole[f, 2]
            flip = valid and flexion[f-1] > 3. and change[f-1] >= 90.
            ok = not flip and (not valid or (outside > 0 and forward > 0))
            yield [player, key, '左' if j == 7 else '右', f+1, f-t,
                   round(flexion[f], 2), round(100*(elbow[f, 2]-shoulder[f, 2]), 2),
                   round(outside, 4), round(forward, 4), round(change[f-1], 2),
                   '通過' if ok else '檢查']


if __name__ == '__main__':
    root = Path(sys.argv[1])
    rows = [row for folder in sorted((root / 'clips').iterdir()) if folder.is_dir()
            for key in ('two', 'tom') for row in inspect(root, folder.name, key)]
    with Path(sys.argv[2]).open('w', encoding='utf-8-sig', newline='') as dest:
        writer = csv.writer(dest)
        writer.writerow(['球員代碼', '動作代碼', '手臂', '片段格數', '相對離手格數',
                         '屈肘角度（度，伸直為零）', '肘相對肩的前移（公分）',
                         '屈肘方向向外分量', '屈肘方向向前分量', '屈肘方向逐格變化（度）', '結果'])
        writer.writerows(rows)
    passed = sum(r[-1] == '通過' for r in rows)
    print(f'{passed}/{len(rows)}')
    if not rows or passed < len(rows):
        raise SystemExit(1)
