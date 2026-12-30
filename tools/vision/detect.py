"""Finds the players and the ball in a video from a camera that does not move. Writes the tracks for tools/vision/report.js.

python3 tools/vision/detect.py video.mp4 --court court.json --model yolox_m.onnx --out match.json
python3 tools/vision/detect.py video.mp4 --still 20 --out frame.png      # a picture to mark the points of the court

The ball: a small bright object that moves, on a path that is smooth between two contacts. No trained model is necessary for it.
The players: YOLOX (Apache 2.0), https://github.com/Megvii-BaseDetection/YOLOX/releases
Refer to docs/vision.md.
"""
import argparse
import json
import multiprocessing as mp
import os
import subprocess

import cv2
import numpy as np


def frames(path, first=0, last=10**9):
    cap = cv2.VideoCapture(path)
    # A jump inside a video with an irregular frame rate is not exact, thus read from the start.
    for i in range(last):
        if not cap.grab():
            break
        if i >= first:
            t = cap.get(cv2.CAP_PROP_POS_MSEC) / 1000
            ok, im = cap.retrieve()
            if ok:
                yield i, t, im


def same(a, b):
    """The strongest change of a small block: a ball or a player that moves changes some blocks very much, and compression changes all of them only a little."""
    small = [cv2.resize(x, None, fx=1 / 8, fy=1 / 8, interpolation=cv2.INTER_AREA) for x in (a, b)]
    return np.partition(cv2.absdiff(*small).max(2).ravel(), -8)[-8] < 20


def view(im):
    return cv2.GaussianBlur(cv2.resize(cv2.cvtColor(im, cv2.COLOR_BGR2GRAY), (96, 54), interpolation=cv2.INTER_AREA), (3, 3), 0).astype(np.float32)


def blobs(prev, cur, nxt, scale, area_mask=None):
    """Small bright objects that are at this place only in the middle one of three frames."""
    a, b, c = (cv2.GaussianBlur(x, (3, 3), 0) for x in (prev, cur, nxt))
    # More green than before and after. The ball is yellow, but a fast ball mixes with the court: on a blue court it is cyan, and its red does not change.
    m = cv2.min(cv2.subtract(b[:, :, 1], a[:, :, 1]), cv2.subtract(b[:, :, 1], c[:, :, 1]))
    if area_mask is not None:
        m = cv2.bitwise_and(m, area_mask)
    mask = cv2.morphologyEx((m > 22).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    n, lab, st, cen = cv2.connectedComponentsWithStats(mask, connectivity=8)
    out = []
    for i in range(1, n):
        x, y, w, h, area = st[i]
        if not 8 * scale**2 <= area <= 700 * scale**2 or max(w, h) > 70 * scale:
            continue
        part = lab[y:y + h, x:x + w] == i
        weight = m[y:y + h, x:x + w] * part
        s = float(weight.sum())
        ys, xs = np.mgrid[y:y + h, x:x + w]
        out.append((float((xs * weight).sum() / s), float((ys * weight).sum() / s), float(area), float(weight.max())))
    return sorted(out, key=lambda q: -q[3])[:60]


class People:
    def __init__(self, model):
        import onnxruntime as ort
        o = ort.SessionOptions()
        o.intra_op_num_threads = 1
        self.net = ort.InferenceSession(model, o, providers=['CPUExecutionProvider'])
        self.size = self.net.get_inputs()[0].shape[2]
        g, s = [], []
        for k in (8, 16, 32):
            n = self.size // k
            y, x = np.mgrid[:n, :n]
            g.append(np.stack([x, y], -1).reshape(-1, 2))
            s.append(np.full((n * n, 1), k))
        self.grid, self.stride = np.concatenate(g), np.concatenate(s)

    def __call__(self, im, crop):
        x0, y0, x1, y1 = crop
        part = im[y0:y1, x0:x1]
        k = self.size / max(part.shape[:2])
        pad = np.full((self.size, self.size, 3), 114, np.uint8)
        small = cv2.resize(part, None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
        pad[:small.shape[0], :small.shape[1]] = small
        r = self.net.run(None, {self.net.get_inputs()[0].name: pad.astype(np.float32).transpose(2, 0, 1)[None]})[0][0]
        score = r[:, 4] * r[:, 5]                    # class 0 is a person
        keep = score > 0.3
        c, wh, score = ((r[:, :2] + self.grid) * self.stride)[keep], (np.exp(r[:, 2:4]) * self.stride)[keep], score[keep]
        box = np.concatenate([c - wh / 2, wh], 1) / k
        pick = cv2.dnn.NMSBoxes(box.tolist(), score.tolist(), 0.3, 0.55)
        return [[float(box[i][0] + x0), float(box[i][1] + y0), float(box[i][2]), float(box[i][3]), float(score[i])] for i in np.array(pick).reshape(-1)]


def work(job):
    path, first, last, crop, model, step, scale, gap, ref, court_mask = job
    cv2.setNumThreads(1)
    net, out, q = People(model) if model else None, [], []
    # some frames more on each side, for the difference
    for i, t, im in frames(path, max(0, first - 2 * gap), last + 2 * gap):
        # a highlights video changes the camera, and the points of the court are correct for only one of them
        if ref is not None and np.median(np.abs(view(im) - ref)) > 5:
            q.clear()
            continue
        # a recording of a screen repeats some frames: no change, thus no new information
        if q and same(im, q[-1][2]):
            continue
        q.append((i, t, im))
        if net and first <= i < last and i % step == 0:
            out.append(('people', i, t, net(im, crop)))
        if len(q) == 2 * gap + 1:
            (_, _, a), (j, tj, b), (_, _, c) = q[0], q[gap], q[-1]
            x0, y0, x1, y1 = crop
            if first <= j < last:
                out.append(('ball', j, tj, [(u + x0, v + y0, *r) for u, v, *r in blobs(a[y0:y1, x0:x1], b[y0:y1, x0:x1], c[y0:y1, x0:x1], scale, court_mask)]))
            q.pop(0)
    return out


def tracks(cand, times, boxes, scale, jitter=0.0):
    """Joins the candidates to smooth pieces. A piece ends at a contact, because the direction changes there."""
    fr = sorted(cand)
    pos = {f: i for i, f in enumerate(fr)}
    pieces = []

    # a frame with an incorrect time moves the ball along its path
    def late(path):
        return 2 * jitter * np.hypot(path[-1][1] - path[0][1], path[-1][2] - path[0][2]) / max(0.02, abs(times[path[-1][0]] - times[path[0][0]]))

    def extend(seed, way):
        path = list(seed)
        miss, i = 0, pos[path[-1 if way > 0 else 0][0]] + way
        while 0 <= i < len(fr) and miss < 3:
            f = fr[i]
            if abs(times[f] - times[path[-1 if way > 0 else 0][0]]) > 0.15:
                break
            near = path[-5:] if way > 0 else path[:5]
            t = np.array([times[p[0]] for p in near])
            deg = 2 if len(near) >= 5 else 1
            pu, pv = (np.polyval(np.polyfit(t - times[f], [p[k] for p in near], deg), 0) for k in (1, 2))
            tol = (9 + 5 * miss) * scale + 0.12 * np.hypot(near[-1][1] - near[-2][1], near[-1][2] - near[-2][2]) + late(near)
            best = min(cand[f], key=lambda q: np.hypot(q[0] - pu, q[1] - pv), default=None)
            if best is not None and np.hypot(best[0] - pu, best[1] - pv) < tol:
                p = (f, best[0], best[1], best)
                path = path + [p] if way > 0 else [p] + path
                miss = 0
            else:
                miss += 1
            i += way
        return path

    used = set()
    at = {f: np.array([q[:2] for q in cand[f]]).reshape(-1, 2) for f in fr}
    for a, b, c in zip(fr, fr[1:], fr[2:]):
        if times[c] - times[a] > 0.13 or not (len(at[a]) and len(at[b]) and len(at[c])):
            continue
        # all pairs of the first two frames, then the place where the third point must be
        step = at[b][None] - at[a][:, None]
        d = np.hypot(step[..., 0], step[..., 1])
        i, j = np.where((d > 2.5 * scale) & (d < 190 * scale))
        if not len(i):
            continue
        k = (times[c] - times[b]) / max(1e-3, times[b] - times[a])
        off = (at[b][j] + k * step[i, j])[:, None] - at[c][None]
        e = np.hypot(off[..., 0], off[..., 1])
        extra = 2 * jitter * d[i, j] * (1 + k) / max(0.02, times[c] - times[a])
        n, m = np.where(e <= (5 * scale + 0.1 * d[i, j] + extra)[:, None])
        for x in np.argsort(e[n, m]):
            p, q, r = cand[a][i[n[x]]], cand[b][j[n[x]]], cand[c][m[x]]
            if (b, q[0], q[1]) in used:
                continue
            path = extend(extend([(a, *p[:2], p), (b, *q[:2], q), (c, *r[:2], r)], 1), -1)
            if len(path) >= 5:
                used.update((f, u, v) for f, u, v, _ in path)
                pieces.append(path)

    def value(path):
        t = np.array([times[p[0]] for p in path])
        way = np.hypot(np.diff([p[1] for p in path]), np.diff([p[2] for p in path])).sum()
        speed = way / max(1e-3, t[-1] - t[0]) / scale
        inside = np.mean([any(x < p[1] < x + w and y < p[2] < y + h for x, y, w, h, _ in boxes.get(p[0], [])) for p in path])
        # the ball is brighter than the court behind it, and most of the other objects are not
        bright = np.median([p[3][3] for p in path])
        # shoes, hands and rackets are inside a box, and they are slow
        return len(path) * (1 - 0.85 * inside) * min(1, speed / 220) * np.clip(bright / 90, 0.3, 1.2)

    # the best sequence of pieces that do not overlap by more than two frames
    pieces = sorted(((p, value(p)) for p in pieces), key=lambda q: q[0][-1][0])
    pieces = [q for q in pieces if q[1] > 2.2]
    best, back = [], []
    end = np.array([(p[-1][0], times[p[-1][0]], p[-1][1], p[-1][2]) for p, _ in pieces]).reshape(-1, 4)
    for i, (p, v) in enumerate(pieces):
        b, k = v, -1
        ok = np.where(end[:i, 0] <= p[0][0])[0]
        if len(ok):
            gap = (times[p[0][0]] - end[ok, 1]) * 25
            far = np.hypot(p[0][1] - end[ok, 2], p[0][2] - end[ok, 3]) / scale
            total = np.array(best)[ok] + v - 3.0 * np.maximum(0, far / (gap + 1) / 90 - 1)      # the ball cannot jump
            if total.max() > b:
                b, k = float(total.max()), int(ok[int(np.argmax(total))])
        best.append(b)
        back.append(k)
    out, i = {}, int(np.argmax(best)) if best else -1
    while i >= 0:
        for f, u, v, _ in pieces[i][0]:
            out.setdefault(f, (u, v))
        i = back[i]
    return out


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument('video')
    a.add_argument('--out', required=True)
    a.add_argument('--court', help='JSON with the points of the court: {"near-left-service": [u, v], ...}')
    a.add_argument('--model', help='YOLOX in the ONNX format')
    a.add_argument('--still', type=float, help='write only the frame at this second')
    a.add_argument('--view', type=float, help='second of a frame from the camera of --court: the frames of all other cameras are ignored')
    a.add_argument('--fps', type=float, default=0, help='frame rate of the match. The default is the rate of the file, which is incorrect for a recording of a screen')
    a.add_argument('--recorded', action='store_true', help='the video is a recording of a screen: its frame times are not exact, and report.js corrects them')
    a.add_argument('--from', dest='first', type=int, default=0)
    a.add_argument('--to', dest='last', type=int, default=10**9)
    a.add_argument('--every', type=int, default=3, help='find the players in each n-th frame')
    a.add_argument('--jobs', type=int, default=max(1, mp.cpu_count() - 1))
    a.add_argument('--cache', help='file for the candidates: a second run with other settings then does not read the video again')
    a.add_argument('--level', default='pro', choices=['pro', 'club'])
    o = a.parse_args()
    if o.still is None and not o.court:
        a.error('--court is necessary, because report.js calculates the camera from it. Only --still operates without it')
    if o.recorded and not o.fps:
        a.error('--recorded needs --fps, the frame rate of the match. The rate of the recording is different')
    if o.still is not None:
        im = next(im for _, t, im in frames(o.video) if t >= o.still)
        cv2.imwrite(o.out, im)
        return
    cap = cv2.VideoCapture(o.video)
    total = min(o.last, int(cap.get(cv2.CAP_PROP_FRAME_COUNT)))
    # an intro can be black or have a small title, thus the frame of the main camera gives the size of the picture
    main_view = next((im for _, t, im in frames(o.video) if t >= o.view), None) if o.view is not None else None
    if o.view is not None and main_view is None:
        a.error('--view is after the end of the video')
    im = main_view if main_view is not None else next(frames(o.video, o.first))[2]
    lit = np.where(im.max(axis=(0, 2)) > 40)[0], np.where(im.max(axis=(1, 2)) > 40)[0]
    if not len(lit[0]) or not len(lit[1]):
        a.error('the first frame is black. Give a time of the main camera with --view, or a different first frame with --from')
    crop = [int(lit[0][0]), int(lit[1][0]), int(lit[0][-1]) + 1, int(lit[1][-1]) + 1]      # without black borders
    scale = (crop[2] - crop[0]) / 1920
    # the ball must move by more than its size between the frames of the difference, thus about 0.04 s
    gap = max(1, round((o.fps or cap.get(cv2.CAP_PROP_FPS)) * 0.04))
    mask = None
    if o.court:
        node = subprocess.run(['node', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'camera.js'), o.court, str(im.shape[1]), str(im.shape[0])], capture_output=True, text=True, check=True)
        cam = json.loads(node.stdout)
        print(f'camera error {cam["rms"]:.1f} px, largest at {cam["worst"]}')
        mask = np.zeros(im.shape[:2], np.uint8)
        cv2.fillPoly(mask, [np.array(cam['region'], np.int32)], 255)
        mask = mask[crop[1]:crop[3], crop[0]:crop[2]]
    ref = view(main_view) if main_view is not None else None
    cut = np.linspace(o.first, total, o.jobs + 1).astype(int)
    if o.cache and os.path.exists(o.cache):
        done = json.load(open(o.cache))
    else:
        # spawn: a fork copies the locks of the OpenCV threads and then the workers wait forever
        with mp.get_context('spawn').Pool(o.jobs) as pool:
            done = [x for part in pool.map(work, [(o.video, int(b), int(c), crop, o.model, o.every, scale, gap, ref, mask) for b, c in zip(cut, cut[1:])]) for x in part]
    if o.cache and not os.path.exists(o.cache):
        json.dump(done, open(o.cache, 'w'))
    ball = {i: q for k, i, _, q in done if k == 'ball'}
    people = {i: q for k, i, _, q in done if k == 'people'}
    raw = {i: t for _, i, t, q in done if q}
    ball = {i: q for i, q in ball.items() if q}
    order = sorted(raw)
    times = {i: raw[i] for i in order}
    near = {f: people.get(min(people, key=lambda g: abs(g - f)), []) for f in ball} if people else {}
    # two frames of the recording with the same time are one frame of the match
    for a, b in zip(order, order[1:]):
        if times[b] <= times[a]:
            ball.pop(b, None)
    # a rally ends where the view changes or the ball is away for a long time
    kept = sorted(ball)
    parts = [[]]
    for f in kept:
        if parts[-1] and times[f] - times[parts[-1][-1]] > 1:
            parts.append([])
        parts[-1].append(f)
    rallies = []
    for part in parts:
        path = tracks({f: ball[f] for f in part}, times, near, scale, 0.012 if o.recorded else 0)
        groups = [[]]
        for f in sorted(path):
            if groups[-1] and times[f] - times[groups[-1][-1]] > 2.5:
                groups.append([])
            groups[-1].append(f)
        for g in groups:
            if len(g) < 12:
                continue
            first, last = times[g[0]] - 0.5, times[g[-1]] + 0.5
            rallies.append({
                'ball': [[round(float(times[f]), 4), round(path[f][0], 1), round(path[f][1], 1)] for f in g],
                'feet': [[round(float(times[f]), 4), round(x + w / 2, 1), round(y + h, 1), round(h, 1)] for f in sorted(people) if f in times and first <= times[f] <= last for x, y, w, h, _ in people[f]],
            })
    match = {
        'source': 'video', 'level': o.level, 'size': [im.shape[1], im.shape[0]], 'sigma': round(1.5 * scale, 2), 'fps': o.fps or cap.get(cv2.CAP_PROP_FPS), 'recorded': o.recorded,
        'court': json.load(open(o.court)) if o.court else {},
        'rallies': rallies,
    }
    json.dump(match, open(o.out, 'w'))
    print(f'{len(kept)} different frames, ball in {sum(len(r["ball"]) for r in rallies)}, players in {len(people)}, {len(rallies)} rallies')


if __name__ == '__main__':
    main()
