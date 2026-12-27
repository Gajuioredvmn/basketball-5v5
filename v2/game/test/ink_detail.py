"""Render narrow eye strokes, highlights and the packed face mask without loading a match."""
import asyncio
import json
from pathlib import Path
import subprocess

from lib import async_playwright, browser


SOURCES = """
import {Ink} from './src/ink.js';
const ink=new Ink(null,null,null);
console.log(JSON.stringify([ink.flow.fragmentShader,ink.paint.fragmentShader]));
"""

CHECK = """([flow,paint])=>{
  const canvas=document.createElement('canvas'),n=48;
  canvas.width=canvas.height=n;
  const gl=canvas.getContext('webgl2',{antialias:false});
  function compile(type,src){
    const s=gl.createShader(type);
    gl.shaderSource(s,'precision highp float;\\n'+src);
    gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
    return s;
  }
  function draw(src,input){
    const program=gl.createProgram(),loc=k=>gl.getUniformLocation(program,k);
    const vs='attribute vec2 p; varying vec2 v; void main(){ v=p*.5+.5; gl_Position=vec4(p,0.,1.); }';
    gl.attachShader(program,compile(gl.VERTEX_SHADER,vs));
    gl.attachShader(program,compile(gl.FRAGMENT_SHADER,src));
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const p=gl.getAttribLocation(program,'p');
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    gl.enableVertexAttribArray(p);
    gl.vertexAttribPointer(p,2,gl.FLOAT,false,0,0);
    function texture(index,name,rgba){
      const data=new Uint8Array(n*n*4);
      for(let i=0;i<n*n;i++)data.set(rgba(i%n),i*4);
      gl.activeTexture(gl.TEXTURE0+index);
      gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,n,n,0,gl.RGBA,gl.UNSIGNED_BYTE,data);
      gl.uniform1i(loc(name),index);
    }
    texture(0,'tA',input);
    texture(1,'tB',()=>[255,255,255,255]);
    texture(2,'tF',()=>[0,0,0,255]);
    gl.uniform2f(loc('px'),1/n,1/n);
    for(const k of ['face','exposure','asp'])gl.uniform1f(loc(k),1);
    gl.uniform1f(loc('res'),n);
    gl.drawArrays(gl.TRIANGLES,0,3);
    const out=new Uint8Array(n*n*4);
    gl.readPixels(0,0,n,n,gl.RGBA,gl.UNSIGNED_BYTE,out);
    if(gl.getError()!==gl.NO_ERROR)throw Error('readback');
    return x=>Array.from({length:n},(_,y)=>out[4*(n*y+x)]).reduce((a,b)=>a+b)/n;
  }
  // Same luminance and pigment at both sides of the coverage boundary.
  const mask=draw(flow,x=>[64,127,x<24?0:255,237]);
  // One-texel pigment lines, both directions, under constant lighting.
  const ink=draw(paint,x=>[64,x===16?198:x===32?56:127,255,237]);
  return [mask(23),ink(15)-ink(16),ink(32)-ink(31)];
}"""


async def main():
    src = Path(__file__).resolve().parents[1]
    shaders = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', SOURCES], cwd=src))
    async with async_playwright() as pw:
        b = await browser(pw)
        try:
            page = await b.new_page()
            edge, stroke, shine = await page.evaluate(CHECK, shaders)
            print('mask, dark stroke, white glint', edge, stroke, shine)
            assert edge < 1 and stroke > 60 and shine > 60
        finally:
            await b.close()


if __name__ == '__main__':
    asyncio.run(main())
