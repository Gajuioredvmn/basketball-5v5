import assert from 'node:assert/strict';
import {possessionCue} from '../src/arena-clock.js';

for(const team of [0,1])for(const quarter of [4,5,6])for(const mode of ['game','series']){
  const state={quarter,mode,phase:'live',clock:24,score:[89,89]};
  const ball={state:'held'},cue=()=>possessionCue(state,ball,false);
  assert.equal(cue(),'平手');
  assert.equal(possessionCue(state,ball,true),'');
  ball.state='shot';
  ball.shot={team,kind:'jump',three:false,
    get make(){throw Error('cannot know the result')},
    get finish(){throw Error('cannot know the contact')}};
  assert.equal(cue(),'拚領先');
  state.score[1-team]=91;
  assert.equal(cue(),'拚追平');
  ball.shot.three=true;
  assert.equal(cue(),'拚反超');
  state.score[1-team]=92;
  assert.equal(cue(),'拚追平');
  ball.shot.three=false;
  assert.equal(cue(),'3 分差');
  state.score[1-team]=90;
  ball.missed=true;assert.equal(cue(),'1 分差');
  ball.missed=false;state.phase='inbound';assert.equal(cue(),'1 分差');
  state.phase='live';state.score[1-team]=93;assert.equal(cue(),'');
  state.score[1-team]=91;
  for(const patch of [{phase:'dead'},{phase:'ft'},{phase:'replay'},{quarter:3},{clock:24.1},{clock:0},{mode:'practice'}]){
    assert.equal(possessionCue({...state,...patch},ball,false),'');
  }
}
console.log('One-possession score cues passed, both teams through double overtime');
