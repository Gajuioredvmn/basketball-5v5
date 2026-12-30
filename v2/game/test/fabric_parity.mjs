// The packed vertex offsets are the data actually sent to both render meshes.
// The reference was made using the JS solver at d83fa26. Each digest covers
// both LODs, resets, long frames, moving skin, ball contact and cloth sway.
import {createHash} from 'node:crypto';
import {readdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {courtRig} from '../tools/athletes/packed-surfaces.mjs';
import {Fabric} from '../src/fabric.js';

// Computed with the original JavaScript Fabric and SkinContact from
// d83fa26, using the current decoded rigs. Resculpting changes vertex
// order and the low-detail cloth bindings. The WASM solver must match
// the independent JS result byte for byte, including the hidden panels.
const expected={
  c1:'7d13da6660c6d771036e9e8cb1bb08008135fecd9fb9a1bd6d429070585c4826',
  c2:'337c69ed4ad5acbcf5ef6d744c96ef480c21395e3fd45ae9e5a487a885b81e8d',
  h1:'93d4812bf022cab93d034867d54063298059e244e7522edb162defde66ab903c',
  h10:'468a662bd3c7339c8accff64e22d4908a350c1e7fb2c86eb4bdd111a79b82264',
  h2:'918ac1525efa2aeea9d2a6c105fb4ed8baa6f71c3d0abf2071318e32303424b3',
  h3:'c467f042e579616b95e4c0f8bf931539cc24f8b67ebc8b09a4a8e51ec9f8746a',
  h4:'45cb5b3024d22f06f213b1ed06e5e18e9a6056d3b527924272b0a48e18b1828b',
  h5:'9b52d5b59a03207bb379a65072b1eb002f339b9c4548d170208d6e294e59b847',
  h6:'3c0e5669e2a36bee049d3ccb9cd03aceccd6f0e131dbdac776055ca4ce83b763',
  h7:'18dc7c3591f9afee844c57cd2ecb626c5f5dc6f82a13bb3ef16532d50956ce58',
  h8:'82e534d08fc40df5be290d70d6a2d82aed24035b2b9e136de07da9e7ea7c0d61',
  h9:'7e3b90fcd0466e079787bc78a8211541a3229eb84378774b55bf5eeadfa037a2',
  j1:'62599193bd569aea4338492717056bd15472fe35a8002e3c0c273c9730054f43',
  j10:'e04e4a8cf7382fb37b0729aa06d12cb33a35c31aa3bb640abc058c727a5c74d1',
  j2:'060dcc8dde7d08b957a4a347a75ab84a29c13701ff910a606dd614a6e8f543a9',
  j3:'3ca2e18f04ba31333b3716e46f7adb8ec2df36362415ebecc7835e58c56e009f',
  j4:'0f2b5db19126df6c54f1c9fee98a65421eff1e9a2f46bdd80bf3b91940f325ca',
  j5:'252e6f95e2382da5b9bf80bfb1c6121d0c39ddedec4e399910570089a7ebedb4',
  j6:'63cc8cad3d7511ed8e2a407d95b78eb58a009082795b2362d6f99d9373050652',
  j7:'9e33b56d4c44c33823682f2c7caeb44f75a2691d107c51073a7a3bcfa69ea9f5',
  j8:'d3d8cea8e84812b967f994a7fe177470ba9c41068cad3f393ac0819b13fc6966',
  j9:'90efe12d3b7fc3464beba7e4e7ec7543fc10aed41bae932dae4f5028fb55bb23',
  k1:'b03d63e64eaf2c2809706d05e2e4b459cc4ddaffa9f03473c52d4e5dcf47fcf4',
  n1:'07bcaf50fe27a2e289175f73af3da2326e09e5b756aa2122404aa8494efdf14e',
  n10:'621c4d70066541f6940abb54f3f2853fa900561a58a6e8bd5b0904e14f96c38e',
  n2:'0c964577e5e51e2f23b4c7be8c3f529477789e645abcdff2d3d6bab3880e8153',
  n3:'3042eadcfb4a5bed63aca67a5093fc283ebb68ec935a24af2f4a4a3438bd5c8b',
  n4:'92a58cd6813313a6b5a9cc6e52fc02527b79203d56f632868e6bbe3a037764c4',
  n5:'be56466bab28826ada48df31c183aceaf8263efd8fdaea14f776362c58a9c6c0',
  n6:'85bb0cb5fde8dec49d8ae9878c3103accff8627c1c3eba049639c81ec57dad5f',
  n7:'1a54113008637fdb16c2a1cce033cefe801f2b24181cb97bdd9ca1f5400e8692',
  n8:'87a764b7e44a97948166aee63567292952022b939dc675de87551e8bda0fa76b',
  n9:'941fa81a1c740e9cda372b7358737abc2d0164fe918c6347ca41fad06e1ae7e1',
  p1:'8b23822f90283d903824da8024caf9747aca303d65f61cbb71a397fd1915b71d',
  p2:'a6155ee02e6009cd4dbbcb59d3d7a9044506fed3190356cf0a2b571891c3e2f5',
  p3:'33641bd545f90807dcb251456b3161e6335250ba83561846ab807853111cf746',
  p4:'b498d138f203a6957effd42e0dbbfb1239ccec1402e883a40e95f40c06543e9b',
  p5:'61bdfb4f27a6fbaddfb4c03bab17ec01166e8b8ea5f4cfea64f659471739b17f',
  p6:'408b1ac0bd5a104617f0d033f2685cba5c5787a2d3b3c7a0deb9bc1d7c7e2a16',
  p7:'3d332ce7fbf69d0ef2dd2a0f9847e210b616944a12c8b9c28ab3b8898b07617e',
  p8:'56b0c8dcade00bc66b63e1c2bdd82d8d8652aa1b662effc84bf1165977af23ce',
  q1:'cb7476808a31d4873f225616603fea535e3fe98ad3d4f632a7a25718b005e910',
  q2:'e09e849c9128930b8eafa9eaebd23e986b3cd7a4e3393888c983ab2ab2a01520',
  q3:'3037b797b4fe7822a282c82043cced2af79ad210ee067ef8edbd71b956d1ebca',
  q4:'bc09b66bf743508c2017eb533ace255ba68e10b57f175afa7dff5484ad133f3a',
  q5:'1c95ff0aa3a45d52a8cdaf0edd8fa146a94b988fa103e05fe7827fc9e02a6a19',
  q6:'06d07cbee0f2cb45c97289524f5a4b3e5ecf51c567af15e12cf9704fd00900a4',
  q7:'92bba63273f4133ad7f3ba9554d159d6809b4487ba5e45bd2dab04271a5df177',
  q8:'d8d743102911e779f9126a6c0fa751345fb726b20b26acfb65ccf542e9a3ecd9',
  y1:'dee14625882c20390bba22965aae205b649b36d5c0f21148267674f09902bcda',
  y10:'405a53e1b13b19c5735aa5c009f80ef618fbce9749fdc1bee0ecfddd29b5cfe0',
  y2:'2eff5519e553037463bd47dae82f71e53b02aef7193d426b2418e661f5438083',
  y3:'c7f41e9d0267927fefd7879a5787c6da297f7bd642694d40c358ab60b4b74486',
  y4:'90eb47d5256e674550997c4b87dc10a4539cbba6380a4a149c76b99587057617',
  y5:'93eaac5afd441f3773f59dedeab0db78ff40a86a50adae2a9e587c5fdbd4d4bb',
  y6:'df8cdfd101eced2c9b7fbc14b7a0beec1ac50cff8b6974383859fcf154e9cb4d',
  y7:'43a2e2768a5186ee83d1e0d1bcd1366f2c7028b165abeb096f8934ef74ed6afc',
  y8:'8b79a392bc3402331e9b53ca7424e60969a10335dde0cb141e22e1f0665debd0',
  y9:'0b973e9ed4d0c8b609a2ce043669e9779bce6b7970e1f1d4d782baaa41ee47fd',
  k2:'5e6582ec60503615f94c58d02cd39479393f29143dfa90d4d077d297db58ee7a',
};
const ids=readdirSync(new URL('../../assets/',import.meta.url))
  .filter(f=>/^pro_[ckqphjny](?:[1-9]|10)\.bin$/.test(f))
  .map(f=>f.slice(4,-4)).concat('k2');
assert.equal(ids.length,60);
let samples=0;
for(const id of ids){
  const {attrs,index,rig,lowDetail}=await courtRig(id);
  const garment=new Fabric(attrs,index,rig.jp.flat(),rig.H);
  garment.court(lowDetail());
  const M=new Float32Array(1024),kit=new Float32Array(5),ball=new Float32Array(3);
  const digest=createHash('sha256'),packed=new Int16Array(garment.count*3);
  for(let i=0;i<36;i++){
    for(let q=0;q<56;q++){
      const t=Math.sin(i/7+q*.45)*.24,c=Math.cos(t),s=Math.sin(t);
      M.set([1,0,0,0,0,c,s,0,0,-s,c,0,Math.sin(i/30)*4,Math.sin(i/6)*.3,Math.cos(i/40)*3,1],q*16);
    }
    for(let q=0;q<5;q++)kit[q]=.02*Math.cos(q+i/5);
    ball.set([M[12]+.11,M[13]+1.3,M[14]+.18]);
    if(i===8)garment.reset();
    garment.detail(i%11<6);
    const out=garment.step(M,kit,i%4?ball:null,i===17?.14:i%2?1/60:1/30);
    for(const n of garment.list)for(let j=n*3;j<n*3+3;j++){
      samples++;
      packed[j]=Math.round(out[j]*32767);
    }
    assert.deepEqual(garment.packed,packed,id+' frame '+i);
    digest.update(packed);
  }
  assert.equal(digest.digest('hex'),expected[id],id);
}
console.log('Matched original cloth offsets for',ids.length,'players and',samples,'coordinate updates');
