"""Capture slow frames in perf.py's scenario. Usage: python test/frame_spikes.py [--csv frames.csv]"""
import argparse
import asyncio
import bisect
import csv
import os
import statistics
import threading
import time

from perf import G, JS

# Add observations *after* both intervals have closed. Keep the two real draws,
# simulation, measurement boundaries and warmup in sync with the release gate.
def instrument(benchmark):
    def insert(source, marker, code):
        if source.count(marker) != 1:
            raise ValueError(f'perf.py changed, expected one {marker!r}')
        return source.replace(marker, code + marker)

    source = insert(benchmark, 'const T=[]', 'const frames=[];')
    source = insert(source, 'T.push(b-a+d-c)', '''
      const actions=[];
      let clothes=0, close=0;
      for(const p of g.players){
        if(p.action)actions.push(p.team+'#'+p.num+' '+p.action);
        const body=p.A?.body;
        if(body?.cloth?.active && body.fabricTime===0 && body.group.visible){
          clothes++;
          if(body.near)close++;
        }
      }
      frames.push([i, a, b-a+d-c, b-a, d-c, S.phase, g.ball.state,
                   actions.join(' / '), clothes, close, c-b]);
    ''')
    return insert(source, 'avg:av(T)', 'frames,origin:performance.timeOrigin,')


FIELDS = ('frame', 'start_ms', 'total_ms', 'tick_ms', 'prep_ms', 'phase',
          'ball', 'actions', 'cloth_updates', 'close_ups', 'cinematic_gap_ms')


class Scheduler:
    """Linux diagnostic, never used by the normal release test.

    schedstat records CPU time and time runnable but waiting in a run queue.
    The guest OS may account for hypervisor delays separately. Do not use
    these estimates as a substitute for the elapsed times.
    """
    def __init__(self, pid):
        self.file = open(f'/proc/{pid}/schedstat', encoding='ascii')
        # Steal is a per-vCPU counter. Only interpret it when the thread
        # stays on one known CPU. The unpinned case intentionally stays blank.
        cpus = os.sched_getaffinity(pid)
        self.core = next(iter(cpus)) if len(cpus) == 1 else None
        self.stat = open('/proc/stat', encoding='ascii') if self.core is not None else None
        self.tick_ms = 1000 / os.sysconf('SC_CLK_TCK')
        self.samples = []
        self.stop = threading.Event()
        self.thread = threading.Thread(target=self.collect, daemon=True)

    def collect(self):
        while True:
            self.file.seek(0)
            run, wait, _ = map(int, self.file.read().split())
            stamp = time.time_ns()/1e6
            steal = 0
            if self.stat:
                self.stat.seek(0)
                key = f'cpu{self.core} '
                line = next(line for line in self.stat if line.startswith(key))
                steal = int(line.split()[8]) * self.tick_ms
            self.samples.append((stamp, run/1e6, wait/1e6, steal))
            if self.stop.wait(.002):
                break

    def finish(self):
        self.stop.set()
        self.thread.join()
        self.file.close()
        if self.stat:
            self.stat.close()

    def values(self, start, end):
        # Interpolate only between samples bracketing each endpoint.
        points = self.samples
        left = bisect.bisect_left(points, (start,)) - 1
        right = bisect.bisect_left(points, (end,))
        if left<0 or right>=len(points):
            return None
        def at(t, col):
            j = bisect.bisect_left(points, (t,))
            a,b = points[j-1:j+1]
            return a[col]+(b[col]-a[col])*(t-a[0])/(b[0]-a[0])
        gap = max(points[i][0]-points[i-1][0] for i in range(left+1,right+1))
        return [at(end,col)-at(start,col) for col in (1,2,3)] + [gap]

    def estimate(self, origin, row):
        _,begin,_,tick,prep,*_,gap = row
        start = origin+begin
        a = self.values(start, start+tick)
        b = self.values(start+tick+gap, start+tick+gap+prep)
        if a and b:
            return [round(a[0]+b[0],2), round(a[1]+b[1],2),
                    round(a[2]+b[2],2) if self.stat else None, round(max(a[3],b[3]),2)]
        return [None]*4


async def run(args):
    # perf.py seeds the measured simulation. Seed the lineup and tipoff too
    # so that two reports on the same build can follow the same possession.
    if args.seed is not None:
        seed = args.seed & 0xffffffff
        os.environ['INIT'] = os.environ.get('INIT', '') + (
            f';{{let state={seed};Math.random=()=>'
            '((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296)}'
        )
    async with G(port=8866, q='auto&manual&fast&pr=2', size=(844, 390)) as game:
        monitor = None
        if args.scheduler:
            client = await game.b.new_browser_cdp_session()
            processes = (await client.send('SystemInfo.getProcessInfo'))['processInfo']
            # play.G opens one game tab in a fresh browser. Exclude spare
            # renderers, whose CPU usage is negligible during model loading.
            task = max((p for p in processes if p['type']=='renderer'),key=lambda p:p['cpuTime'])
            monitor = Scheduler(task['id'])
            monitor.thread.start()
        try:
            result = await game.ev(instrument(JS), [args.seconds])
        finally:
            if monitor:
                monitor.finish()
        if game.err:
            raise RuntimeError(game.err)
    data = result['frames']
    if len(data) != (args.seconds - 2) * 60:
        raise RuntimeError('Unexpected sample count. Check the perf.py warmup.')
    columns = FIELDS
    if monitor:
        columns += ('cpu_est_ms', 'run_queue_est_ms', 'vcpu_steal_est_ms', 'max_sample_gap_ms')
        for row in data:
            row.extend(monitor.estimate(result['origin'],row))
    if args.csv:
        with open(args.csv, 'w', newline='', encoding='utf-8-sig') as out:
            writer = csv.writer(out)
            writer.writerow(columns)
            writer.writerows(data)
    ordered = sorted(data, key=lambda r: r[2])
    n = len(ordered)
    slow = sum(row[2] > 12 for row in ordered)
    print(f"{n} 格，超過 12 ms 共 {slow} 格（{slow/n:.1%}）")
    print(f"平均 {result['avg']:.2f} ms，中位數 {statistics.median(r[2] for r in ordered):.2f} ms，"
          f"P95 {result['p95']:.2f} ms，P99 {ordered[int(.99*n)][2]:.2f} ms，最慢 {result['max']:.2f} ms")
    print(' 格號     總計    運算   畫面準備   布料/近拍   場上狀態')
    for row in ordered[:-11:-1]:
        i, _, total, tick, prep, phase, ball, actions, cloth, close = row[:10]
        print(f'{i:5} {total:8.2f} {tick:7.2f} {prep:8.2f} {cloth:6}/{close}   {phase} {ball} {actions}')
    if monitor:
        run, wait, steal, gap = ordered[-1][-4:]
        print(f'最慢格主執行緒估計 CPU {run} ms，排隊 {wait} ms，最大取樣間隔 {gap} ms')
        if steal is not None:
            print(f'同時段 CPU {monitor.core} 被主機占用約 {steal} ms，計數精度 {monitor.tick_ms} ms。各項會重疊。')
    if args.strict and slow:
        raise SystemExit(1)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--seconds', type=int, default=20)
    parser.add_argument('--csv', help='寫出暖身後的逐格資料')
    parser.add_argument('--seed', type=int, help='固定開賽前的隨機種子')
    parser.add_argument('--scheduler', action='store_true', help='Linux 額外記錄主執行緒排程取樣')
    parser.add_argument('--strict', action='store_true', help='只要有一格超過 12 ms 就失敗')
    opts = parser.parse_args()
    if opts.seconds <= 2:
        parser.error('測試時間必須超過兩秒的暖身期')
    asyncio.run(run(opts))
