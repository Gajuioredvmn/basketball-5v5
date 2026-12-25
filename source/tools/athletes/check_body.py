"""Scan recorded 60 Hz games for joint spikes and feet below the bind floor.

Usage: python tools/athletes/check_body.py ROOT ROOT/body.csv
Uses NumPy and the same fitted rigs and takes as verify_library.py. These
limits are regression guards for this rig, not clinical ranges of motion.
"""
import csv
import json
from pathlib import Path
import sys
import numpy as np

# Maxima in degrees except the last column, a minimum clearance in mm.
HEADERS = ['骨盆到上胸旋轉', '上胸到頭部旋轉', '大腿相對骨盆旋轉', '膝屈曲',
           '膝相鄰格旋轉', '腳踝旋轉', '腳趾偏轉', '手肘屈曲', '手腕偏轉',
           '手掌相鄰格旋轉', '頭部對地最大仰角', '頭部相對胸口相鄰格旋轉',
           '鎖骨相對胸口最大上抬', '腳踝或腳趾最低餘量（毫米）']
GUARDS = np.array([60, 85, 120, 145, 16, 68, 40, 155, 78, 75, 48, 7, 35])


def rotation(matrix):
    # For a rotation through theta, trace(R) = 1 + 2 cos(theta).
    trace = np.trace(matrix, axis1=-1, axis2=-2)
    return np.degrees(np.arccos(np.clip((trace-1)/2, -1, 1))).max()


def angle(a, b):
    return np.degrees(np.arccos(np.clip(np.sum(a*b, axis=-1), -1, 1))).max()


def bind_rotations(q):
    x, y, z, w = (q / np.linalg.norm(q, axis=1, keepdims=True)).T
    return np.stack([1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w),
                     2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w),
                     2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)], axis=1).reshape(-1, 3, 3)


def measure(path, bind, rest):
    data = np.fromfile(path, '<f4').reshape(-1, 841)
    if len(data) < 2 or not np.isfinite(data).all():
        raise ValueError(f'Invalid samples in {path}')
    skin = data[:, :352].reshape(-1, 22, 4, 4).swapaxes(2, 3)
    world = skin[:, :, :3, :3] @ bind
    height = np.sum(skin[:, :, 1, :] * rest, axis=-1) - rest[:, 1]

    def relative(a, b):
        return world[:, a].swapaxes(-1, -2) @ world[:, b]

    sides = []
    for offset in (0, 4):
        arm, thigh = 7+offset, 14+offset
        knee = relative(thigh, thigh+1)
        # A sudden flip around the forearm axis can leave wrist bend unchanged.
        # Compare the full hand orientations, including roll, between 60 Hz samples.
        palm = world[:, arm+2]
        sides.append([rotation(relative(0, thigh)),
                      angle(world[:, thigh, :, 1], world[:, thigh+1, :, 1]),
                      rotation(knee[:-1].swapaxes(-1, -2) @ knee[1:]),
                      rotation(relative(thigh+1, thigh+2)),
                      angle(world[:, thigh+2, :, 1], world[:, thigh+3, :, 1]),
                      angle(world[:, arm, :, 0], world[:, arm+1, :, 0]),
                      angle(world[:, arm+1, :, 0], world[:, arm+2, :, 0]),
                      rotation(palm[:-1].swapaxes(-1, -2) @ palm[1:])])
    # A local neck limit cannot detect a head tipped too far back by
    # the combination of torso lean and overhead tracking. In the bind
    # pose the face looks along +Z, and +Y is the court normal.
    pitch = np.degrees(np.arcsin(skin[:, 5, 1, 2].clip(-1, 1))).max()
    gaze = relative(3, 5)
    gaze_step = rotation(gaze[:-1].swapaxes(1, 2) @ gaze[1:])
    pos = (skin @ rest[..., None])[:, :, :3, 0]
    clavicle = pos[:, [7, 11]] - pos[:, [6, 10]]
    up = skin[:, 3:4, :3, 1]
    lift = (clavicle * up).sum(-1) / np.linalg.norm(clavicle, axis=-1)
    elevation = np.degrees(np.arcsin(lift.clip(-1, 1))).max()
    metrics = np.array([rotation(relative(0, 3)), rotation(relative(3, 5)),
                        *np.max(sides, axis=0), pitch, gaze_step, elevation,
                        1000*height[:, [16, 17, 20, 21]].min()])
    return len(data), metrics


def scan(root, out):
    failures = []
    with out.open('w', encoding='utf-8-sig', newline='') as stream:
        writer = csv.writer(stream)
        writer.writerow(['球員代碼', '動作代碼', '格數', *HEADERS, '檢查結果'])
        count = frames = 0
        for directory in sorted((root/'clips').iterdir()):
            if not directory.is_dir():
                continue
            rig = json.loads((root/directory.name/('rig.json' if directory.name == 'k2' else 'fitted.json')).read_text())
            bind = bind_rotations(np.array(rig['bind'][:22]))
            rest = np.c_[np.array(rig['jp'][:22]), np.ones(22)]
            for path in sorted(directory.glob('*.f32')):
                n, values = measure(path, bind, rest)
                # The rail reach solves shoulder elevation independently.
                limits = GUARDS.copy()
                if path.stem in ('tom', 'two'):
                    limits[-1] = 60
                ok = np.all(values[:-1] <= limits) and values[-1] >= -1.0
                if not ok:
                    failures.append(str(path))
                writer.writerow([directory.name, path.stem, n, *values.round(2), '通過' if ok else '覆查'])
                count += 1
                frames += n
    print(f'{count} takes, {frames} frames, {len(failures)} flagged')
    if not count or failures:
        raise SystemExit(f'Check input or flagged poses {failures[:10]}')


if __name__ == '__main__':
    scan(Path(sys.argv[1]), Path(sys.argv[2]))
