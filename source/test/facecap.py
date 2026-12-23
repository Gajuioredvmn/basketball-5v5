# 每個人物的正面臉（原始姿勢、正交投影、不打光）＋位置圖，給臉部特徵點用   facecap.py 輸出資料夾
from play import *
import base64, numpy as np
JS = r'''([name,N])=>{const g=__g,T=g.THREE;const all=[...g.roster[0],...g.roster[1],...g.staff].filter(p=>p.A);const p=all.find(p=>p.model===name);const c=p.A.body.c,k=c.H/1.8,hy=c.jp[5*3+1]+.085*k,R=.17*k;const cam=new T.OrthographicCamera(-R,R,R,-R,.01,4);cam.position.set(0,hy,2);cam.lookAt(0,hy,0);cam.updateMatrixWorld();
 const run=(mat,type)=>{const s=new T.Scene();s.add(new T.Mesh(c.geo0,mat));const rt=new T.WebGLRenderTarget(N,N,{type,colorSpace:type===T.UnsignedByteType?T.SRGBColorSpace:T.NoColorSpace});g.renderer.setRenderTarget(rt);const cc=new T.Color();g.renderer.getClearColor(cc);g.renderer.setClearColor(0x808080,1);g.renderer.clear();const tm=g.renderer.toneMapping;g.renderer.toneMapping=T.NoToneMapping;g.renderer.render(s,cam);g.renderer.toneMapping=tm;const b=type===T.UnsignedByteType?new Uint8Array(N*N*4):new Float32Array(N*N*4);g.renderer.readRenderTargetPixels(rt,0,0,N,N,b);g.renderer.setRenderTarget(null);g.renderer.setClearColor(cc,1);rt.dispose();const u=new Uint8Array(b.buffer);let o='';for(let i=0;i<u.length;i+=32768)o+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return btoa(o);};
 const a=run(new T.MeshBasicMaterial({map:c.base,side:T.DoubleSide}),T.UnsignedByteType);const q=run(new T.ShaderMaterial({vertexShader:'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec3 v;void main(){gl_FragColor=vec4(v,1.);}',side:T.DoubleSide}),T.FloatType);return [a,q,hy,R,k];}'''
async def main():
    out = sys.argv[1]; os.makedirs(out, exist_ok=True); N = 768
    async with G(q='manual&pr=1&q=180', size=(400, 300)) as g:
        for i in range(120):
            if await g.ev('!!window.__loaded'): break
            await asyncio.sleep(.5)
        await g.ev('()=>{const g=__g;g.newGame();for(let i=0;i<30;i++)g.tick(1);g.render();}')
        names = await g.ev('[...new Set([...__g.roster[0],...__g.roster[1],...__g.staff].filter(p=>p.A).map(p=>p.model))]'); print(names); M = {}
        for n in names:
            a, q, hy, R, k = await g.ev(JS, [n, N]); im = np.frombuffer(base64.b64decode(a), np.uint8).reshape(N, N, 4)[::-1]; Image.fromarray(im[..., :3]).save(f'{out}/{n}.png'); np.save(f'{out}/{n}.npy', np.frombuffer(base64.b64decode(q), np.float32).reshape(N, N, 4)[::-1].copy()); M[n] = dict(hy=hy, R=R, k=k)
        json.dump(M, open(f'{out}/meta.json', 'w')); print(g.err[:3])
asyncio.run(main())
