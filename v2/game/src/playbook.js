// 戰術本（資料）。座標 [u, v]：u＝離籃框多遠（往中線為正）、v＝左右（公尺）；每次開跑會隨機左右鏡射，讓強側換邊。
// 位置代號：1 持球發動的人、S 射手、W 另一個側翼、B 掩護的長人、F 另一個前鋒／長人。
// 每一步：
//   go    {代號:[u,v,'run'?]} 這一步各自要到的地方；沒寫的人留在上一步的位置
//   pnr   'B'                 持球掩護（沿用 10c_plays.js 的擋拆：擋、順下或外彈）；side：1 往強側、-1 往弱側；pop：外彈
//   pick  {by,for,at,to}      無球掩護：by 站到 at 擋，for 貼著他的肩膀跑到 to
//   ball  '1'                 這一步球該在誰手上；球在別人手上就算跑掉，回到自由進攻
//   pass  'W'                 這一步要把球交給誰（路線乾淨才傳）；hand：手遞手
//   post  1                   持球的長人背框單打
//   iso   1                   持球的人自己打
//   read  ['S','B']           邊跑邊看：這些人的機會夠好就給（算法在 mateChance：含球飛的時間與防守補過來的時間）
//   t     秒，最多等多久；min 至少多久
const C = 7.05;   // 底角
export const BOOK = {
  horns: { name: '雙高位擋拆', vs: ['man'], start: { 1: [8.7, 0], B: [6.1, 1.9], F: [6.1, -1.9], S: [1, -C], W: [1, C] }, steps: [
    { ball: '1', t: 1.6 },
    { ball: '1', pnr: 'B', side: 1, go: { F: [7.6, -3.4, 'run'] }, read: ['F', 'S', 'W'], t: 4.6 },
    { ball: '1', read: ['F', 'S', 'W', 'B'], t: 1.4 }] },
  side: { name: '清邊擋拆', vs: ['man'], start: { 1: [7.4, 3.6], B: [4.6, 2.9], F: [1.7, -3.0], S: [6.6, -4.4], W: [1, -C] }, steps: [
    { ball: '1', t: 1.8 },
    { ball: '1', pnr: 'B', side: -1, go: { S: [7.3, -3.0], F: [1.4, -3.3] }, read: ['S', 'W'], t: 4.6 },
    { ball: '1', read: ['B', 'S', 'W'], t: 1.3 }] },
  spain: { name: '背掩護擋拆', vs: ['man'], start: { 1: [8.6, 0], B: [6.0, 1.2], S: [3.6, 0.9], F: [1, -C], W: [1, C] }, steps: [
    { ball: '1', t: 1.6 },
    { ball: '1', pnr: 'B', side: 1, go: { S: [4.6, 0.8] }, read: ['W', 'F'], t: 3.0 },
    { ball: '1', go: { S: [8.0, -2.2, 'run'] }, read: ['B', 'S', 'W', 'F'], t: 2.2 }] },
  floppy: { name: '籃下雙掩護', vs: ['man'], start: { 1: [8.4, 0.6], S: [1.5, -0.4], B: [2.8, 3.4], F: [2.8, -3.4], W: [1, -C] }, steps: [
    { ball: '1', t: 2.0 },
    { ball: '1', pick: { by: 'B', for: 'S', at: [3.2, 3.7], to: [6.3, 5.0] }, read: ['S'], t: 2.4 },
    { ball: '1', go: { S: [6.5, 5.1], B: [1.5, 2.9, 'run'], W: [6.4, -4.6] }, read: ['S', 'B', 'W'], t: 1.5 }] },
  stagger: { name: '連續掩護', vs: ['man'], start: { 1: [8.0, 2.6], S: [1, -C], B: [3.6, -4.6], F: [5.7, -2.9], W: [1, C] }, steps: [
    { ball: '1', t: 1.8 },
    { ball: '1', pick: { by: 'B', for: 'S', at: [3.4, -5.0], to: [5.6, -3.7] }, t: 1.7 },
    { ball: '1', pick: { by: 'F', for: 'S', at: [5.9, -2.7], to: [8.0, -1.0] }, go: { B: [1.5, -2.9] }, read: ['S'], t: 1.9 },
    { ball: '1', go: { S: [7.9, -1.4], F: [1, -C, 'run'] }, read: ['S', 'B', 'W', 'F'], t: 1.5 }] },
  dho: { name: '手遞手', vs: ['man'], start: { 1: [8.2, -1.8], B: [6.4, 2.4], S: [1, C], F: [1.6, -3.0], W: [6.0, -5.2] }, steps: [
    { ball: '1', t: 1.4, go: { B: [6.8, 3.0] } },
    { ball: '1', pass: 'B', t: 1.6 },
    { ball: 'B', go: { 1: [7.6, -2.6], S: [6.2, 4.4, 'run'] }, t: 1.7 },
    { ball: 'B', pass: 'S', hand: 1, go: { S: [6.7, 3.7, 'run'] }, read: ['W'], t: 1.4 },
    { ball: 'S', roll: 'B', drive: 1, read: ['B', 'W', '1'], t: 2.0 }] },
  ucla: { name: '高位背掩護切入', vs: ['man'], start: { 1: [8.3, 0.4], W: [6.2, 5.0], B: [4.7, 2.6], F: [1.7, -3.0], S: [6.2, -5.0] }, steps: [
    { ball: '1', t: 1.4 },
    { ball: '1', pass: 'W', t: 1.6 },
    { ball: 'W', pick: { by: 'B', for: '1', at: [5.7, 1.5], to: [1.3, 1.6] }, read: ['1'], t: 2.0 },
    { ball: 'W', pnr: 'B', side: -1, go: { 1: [1, C], S: [7.0, -3.6] }, read: ['S', '1'], t: 4.0 },
    { ball: 'W', read: ['B', 'S', '1'], t: 1.2 }] },
  flex: { name: '底線橫掩護', vs: ['man'], start: { 1: [7.4, 2.6], W: [1, C], B: [1.8, 2.8], F: [7.2, -2.6], S: [1.6, -3.0] }, steps: [
    { ball: '1', t: 1.8 },
    { ball: '1', pick: { by: 'B', for: 'W', at: [1.4, 4.0], to: [1.3, -1.4] }, read: ['W'], t: 2.0 },
    { ball: '1', pick: { by: 'S', for: 'B', at: [3.4, 1.6], to: [5.8, 3.4] }, go: { W: [1, -C] }, read: ['W', 'B'], t: 2.0 },
    { ball: '1', read: ['B', 'S', 'F', 'W'], t: 1.3 }] },
  iso: { name: '拉開單打', vs: ['man'], start: { 1: [6.9, 3.4], B: [1.6, -3.0], F: [6.9, -3.6], S: [1, -C], W: [6.2, -5.4] }, steps: [
    { ball: '1', t: 1.6 },
    { ball: '1', iso: 1, read: ['F', 'S', 'B'], t: 4.5 }] },
  cross: { name: '低位交叉掩護單打', vs: ['man'], start: { 1: [7.6, 1.0], W: [6.3, 5.0], B: [1.8, -2.9], F: [1.8, 2.9], S: [6.3, -5.0] }, steps: [
    { ball: '1', t: 1.4 },
    { ball: '1', pass: 'W', pick: { by: 'F', for: 'B', at: [1.6, 0.4], to: [1.9, 2.9] }, t: 2.2 },
    { ball: 'W', go: { B: [2.0, 3.0], F: [5.0, -1.4, 'run'], 1: [7.8, -1.6], S: [1, -C] }, t: 0.7 },
    { ball: 'W', pass: 'B', t: 1.6 },
    { ball: 'B', post: 1, read: ['S', '1', 'F'], go: { W: [1, C] }, t: 3.6 }] },
  delay: { name: '高位策應背切', vs: ['man'], start: { 1: [7.6, 2.8], B: [7.4, -0.4], W: [5.8, 5.6], S: [5.8, -5.6], F: [1, -C] }, steps: [
    { ball: '1', t: 1.4 },
    { ball: '1', pass: 'B', t: 1.4 },
    { ball: 'B', go: { W: [1.3, 1.4, 'run'], 1: [6.2, 5.2] }, read: ['W', 'S'], t: 1.5 },
    { ball: 'B', go: { W: [1, C], S: [6.6, -3.2, 'run'] }, read: ['1', 'S'], t: 1.2 },
    { ball: 'B', pass: 'S', hand: 1, t: 1.4 },
    { ball: 'S', roll: 'B', drive: 1, read: ['B', '1', 'F'], t: 1.8 }] },
  high: { name: '罰球線策應破區域', vs: ['zone'], start: { 1: [8.4, 0], W: [6.4, 5.0], S: [6.4, -5.0], F: [1.4, 3.6], B: [1.4, -3.4] }, steps: [
    { ball: '1', t: 1.2, read: ['W', 'S'] },
    { ball: '1', go: { F: [4.7, 0.2, 'run'] }, pass: 'F', read: ['F'], t: 1.8 },
    { ball: 'F', go: { B: [1.2, -1.9], W: [1, C, 'run'], S: [6.6, -4.4] }, read: ['B', 'W', 'S', '1'], drive: 1, t: 1.6 }] },
  over: { name: '單邊人數優勢', vs: ['zone'], start: { 1: [8.0, 1.8], W: [6.0, 5.2], S: [1, C], F: [4.4, 2.0], B: [1.3, -2.9] }, steps: [
    { ball: '1', t: 1.4, read: ['S'] },
    { ball: '1', pass: 'W', t: 1.2, read: ['S', 'W'] },
    { ball: 'W', read: ['S', 'F', 'B'], t: 1.0 },
    { ball: 'W', pass: '1', go: { S: [1, -C, 'run'], 1: [7.8, -1.4] }, read: ['F', 'B'], t: 1.4 },
    { ball: '1', read: ['S', 'F', 'B', 'W'], drive: 1, t: 1.8 }] },
  swing: { name: '外線快速轉移', vs: ['zone'], start: { 1: [8.0, 1.2], F: [7.6, -2.4], W: [5.0, 6.0], S: [5.0, -6.0], B: [1.3, 2.9] }, steps: [
    { ball: '1', pass: 'W', t: 1.3, read: ['W'] },
    { ball: 'W', go: { B: [1.4, 3.3] }, pass: '1', read: ['B', '1'], t: 1.1 },
    { ball: '1', pass: 'F', go: { B: [1.4, -2.9, 'run'] }, read: ['F', 'S'], t: 1.0 },
    { ball: 'F', pass: 'S', read: ['S', 'B'], t: 1.0 },
    { ball: 'S', read: ['B', 'W', 'F'], drive: 1, t: 1.4 }] },
  gap: { name: '切入縫隙分球', vs: ['zone'], start: { 1: [7.8, 0], W: [1, C], S: [1, -C], F: [6.6, -4.2], B: [1.4, 2.8] }, steps: [
    { ball: '1', t: 1.2, read: ['F'] },
    { ball: '1', drive: 1, read: ['W', 'S', 'F', 'B'], t: 2.4 },
    { ball: '1', read: ['W', 'S', 'F', 'B'], t: 1.2 }] },
};
// 訓練出來的數字（tools/ai/train.py 會改寫這一段）：w＝碰到各種防守時的比重、thr＝機會要多好才傳出去（期望得分）、k＝節奏（每步時間的倍率）
export const TUNE = /*TUNE*/{}/*END*/;
