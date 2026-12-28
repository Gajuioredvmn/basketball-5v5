"""比賽用、影子用的輕量模型（src/court-lod.js）事先算好放在 assets/court.bin。

court_lod.py          檢查每個人物都對得上；對不上的會在玩家的手機上現場計算，載入變慢
court_lod.py --make   改了模型、手、衣服、鞋子之後重新產生，再重新 build
"""
import sys, asyncio, os, json, struct, zlib, subprocess, base64, pathlib
from play import G
SRC = pathlib.Path(__file__).resolve().parent.parent
OUT = next(p for p in (SRC / 'assets', SRC.parent / 'assets') if p.exists()) / 'court.bin'
# 三角形依顯示卡的頂點快取重排：檔案小一半，畫起來也少算頂點
PACK = """import {MeshoptEncoder as E} from 'meshoptimizer/encoder';import fs from 'node:fs';await E.ready;
const d=JSON.parse(fs.readFileSync(0,'utf8')),dir={},parts=[];let at=0;
for(const n of Object.keys(d).sort()){dir[n]={h:d[n].h,at:d[n].levels.map(s=>{let u=new Uint32Array(new Uint8Array(Buffer.from(s,'base64')).buffer);const q=u.slice(),[map]=E.reorderMesh(q,true,true),back=new Uint32Array(map.length);map.forEach((to,from)=>{if(to!==0xffffffff)back[to]=from});u=q.map(i=>back[i]);const b=E.encodeIndexBuffer(new Uint8Array(u.buffer),u.length,4);parts.push(b);const r=[at,b.length,u.length];at+=b.length;return r})}}
process.stdout.write(JSON.stringify({dir,data:Buffer.concat(parts.map(p=>Buffer.from(p))).toString('base64')}));"""


async def main():
    make = '--make' in sys.argv
    if make: os.environ['INIT'] = 'globalThis.__court={}'
    async with G(port=8893, q='auto&manual&fast&pr=.4&norender', size=(400, 240)) as g:
        await g.pg.wait_for_function('()=>[...__g.roster[0],...__g.roster[1]].every(p=>p.A)', timeout=120000); await asyncio.sleep(3)
        for i in range(2, await g.ev('__g.CLUBS.length')): await g.ev(f'__g.useClubs({i},{i-1},false)')   # 其他縣市的隊伍也要做
        if make:
            d = await g.ev("()=>Object.fromEntries(Object.entries(__court).map(([n,e])=>[n,{h:e.h,levels:e.levels.map(u=>{const b=new Uint8Array(u.buffer,u.byteOffset,u.byteLength);let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192));return btoa(s)})}]))")
            r = json.loads(subprocess.run(['node', '--input-type=module', '-e', PACK], input=json.dumps(d), capture_output=True, text=True, check=True, cwd=SRC).stdout)
            z = zlib.compressobj(9, zlib.DEFLATED, -15); head = json.dumps(r['dir'], separators=(',', ':')).encode(); OUT.write_bytes(struct.pack('<I', len(head)) + head + z.compress(base64.b64decode(r['data'])) + z.flush())
            print(f'{len(d)} 個人物，{OUT.stat().st_size / 1000:.0f} KB → {OUT}'); return
        miss = await g.ev('()=>globalThis.__courtMissed||[]'); print('對不上、要現場計算的人物', miss); assert not miss and not g.err, (miss, g.err)


if __name__ == '__main__': asyncio.run(main())
