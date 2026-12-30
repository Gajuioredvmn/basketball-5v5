import {readFileSync} from 'node:fs';
import {FollowCamera} from '../../src/follow-camera.js';

// vm.Script evaluates a classic script. Supply the actual follow camera
// from the module scope and use the same default as the settings screen.
const source=readFileSync(new URL('../../src/parts/16_render.js',import.meta.url),'utf8');
export const cam=source.slice(0,source.indexOf('const camLook = V3'))
  .replace("import {FollowCamera} from './follow-camera.js';",'');
export const cameraScope={FollowCamera,SET:{view:'broadcast'}};
