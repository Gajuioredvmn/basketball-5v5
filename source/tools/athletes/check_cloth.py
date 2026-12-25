"""Validate the recorded 60 Hz deformation and summarize the triangle audit.

The raw solver clamps each offset component to 1.05 m/s. In the baked data
rounding to half millimetres can change a difference by at most one unit.
Contact totals count frames, not pairs of triangles or visible defects.
"""
from collections import Counter
import csv
import json
from pathlib import Path
import sys

import numpy as np


def measure(root, folder):
    # Match rows by move and frame number since directory order is arbitrary.
    contacts = {}
    with (root / 'measure' / (folder.name + '.csv')).open() as f:
        for move, frame, *counts in csv.reader(f):
            hits = list(map(int, counts))
            key = move, int(frame)
            if key in contacts or len(hits) != 5 or min(hits) < 0:
                raise ValueError(f'{folder.name} {key} invalid contact record')
            contacts[key] = hits
    files = sorted(folder.glob('*.f32'))
    if not files:
        raise ValueError(f'{folder.name} missing takes')
    for pose in files:
        info = json.loads(pose.with_suffix('.stats').read_text())
        frames, vertices = info['n'], info['count']
        if pose.stat().st_size != 841 * 4 * frames or frames < 2 or vertices < 1:
            raise ValueError(f'{pose} invalid pose count')
        buf = np.fromfile(pose.with_suffix('.cloth'), dtype=np.int8)
        offsets = buf.reshape(frames, vertices, 3).astype(np.int16)
        limit = round(2 * 1000 * 1.05 / 60)
        if np.abs(offsets).max() > 124 or np.abs(np.diff(offsets, axis=0)).max() > limit + 1:
            raise ValueError(f'{pose} cloth offset or per-frame change out of range')
        rows = [contacts.pop((pose.stem, i)) for i in range(frames)]
        counts = np.count_nonzero(rows, axis=0)
        yield Counter(takes=1, frames=frames, contacts=sum(map(any, rows)),
                      torso_jersey=int(counts[0]), leg_shorts=int(counts[1]),
                      hand_jersey=int(counts[2]), hand_shorts=int(counts[3]),
                      torso_shorts=int(counts[4]))
    if contacts:
        raise ValueError(f'{folder.name} unmatched contact records')


if __name__ == '__main__':
    root = Path(sys.argv[1])
    totals = Counter()
    for folder in sorted((root / 'clips').iterdir()):
        if folder.is_dir():
            for row in measure(root, folder):
                totals.update(row)
    if not totals['frames']:
        raise ValueError('no cloth frames')
    print(json.dumps(totals, sort_keys=True))
