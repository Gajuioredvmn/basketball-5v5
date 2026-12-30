"""一格裡，貼圖／緩衝上傳夾在哪些繪製中間"""
import sys,asyncio,json; sys.path.insert(0,'/home/claude/work/game/test'); from play import G
HOOK=r'''(()=>{const P=WebGL2RenderingContext.prototype;window.__Q=null;const k={drawElements:'D',drawElementsInstanced:'D',drawArrays:'D',drawArraysInstanced:'D',texSubImage2D:'T',texImage2D:'t',bufferSubData:'B',bufferData:'b',bindFramebuffer:'F',clear:'C',generateMipmap:'M',texStorage2D:'S'};for(const n in k){const o=P[n];P[n]=function(...a){if(window.__Q){__Q.push(k[n]+(n==='bindFramebuffer'?(a[1]?'*':'0'):n==='texSubImage2D'?(a.length>=9?a[4]+'x'+a[5]:'img'):''));if(k[n]==='T'&&__Q.st===undefined){} }return o.apply(this,a)}}})()'''
async def main():
    async with G(9391,(844,390),'auto&manual&fast&clubs=0,1'+(sys.argv[1] if len(sys.argv)>1 else '')) as g:
        pg=g.pg; await pg.add_init_script(HOOK); await pg.reload(); await pg.wait_for_function("()=>window.__g&&__g.roster&&__g.roster.flat().every(p=>p.A)",timeout=90000)
        r=await g.ev('''()=>{const g=__g,S=g.S;for(let i=0;i<60*60&&!(S.phase==='live'&&S.fc&&i>900);i++){if(S.phase==='intro')S.introT=99;g.tick(1);if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}}for(let i=0;i<3;i++){g.tick(1);g.render(1/60)}
        window.__Q=[];g.tick(1);g.render(1/60);const q=__Q;window.__Q=null;return q}''')
        out=[];n=0
        for x in r:
            if x=='D': n+=1; continue
            if n: out.append(f'{n}畫'); n=0
            out.append(x)
        if n: out.append(f'{n}畫')
        print(' '.join(out)); 
        brk=0;seen=False
        for x in r:
            if x[0] in 'FC': seen=False if x[0]=='F' else seen
            if x=='D': seen=True
            if x[0] in 'TtBbM' and seen: brk+=1; seen=False
        print('夾在同一個畫布的繪製中間的上傳（每次都要把整張畫布存出去再讀回來）',brk)
asyncio.run(main())
