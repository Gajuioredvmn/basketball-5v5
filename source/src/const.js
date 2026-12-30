// NBA 規格（94 x 50 呎，換算公尺）
export const HX = 14.325;      // 半場長（47 呎）
export const HZ = 7.62;        // 半場寬（25 呎）
export const RIM_H = 3.048;    // 10 呎
export const RIM_R = 0.2286;   // 籃框直徑 18 吋
// 18 吋是內徑。球碰框、手掛框和顯示的圓管要用同一組尺寸。
export const RIM_MID = RIM_R + .009;
export const RIM_TUBE = .0095;
export const BALL_R = 0.12;
export const BASKET_X = 12.725; // 籃框中心在底線內 5.25 呎
export const BOARD_X = 13.106;  // 籃板正面在底線內 4 呎
export const BOARD_BOTTOM = 2.896;
export const BOARD_W = 1.829;   // 6 呎
export const BOARD_H = 1.067;   // 3.5 呎
export const THREE_R = 7.239;   // 23.75 呎
export const THREE_SIDE = 6.706; // 底角三分 22 呎
export const KEY_HALF = 2.438;  // 禁區寬 16 呎
export const FT_X = 8.535;      // 罰球線在底線內 19 呎
export const CIRCLE_R = 1.829;  // 中圈、罰球圈半徑 6 呎
export const RA_R = 1.219;      // 合理衝撞區半徑 4 呎
export const G = 9.8;

export const TEAM_INFO = [
  { name: '紅隊', color: '#c62828', dark: '#7f1010', num: '#ffffff', trim: '#ffffff' },
  { name: '藍隊', color: '#1d3f91', dark: '#0f2257', num: '#ffffff', trim: '#f2c14e' },
  { name: '裁判', color: '#8e9399', dark: '#222222', num: '#111111', trim: '#111111' },
  { name: '', color: '#151515', dark: '#d4a017', num: '#d4a017', trim: '#d4a017' }, // 啦啦隊（黑金）
];
export const PALETTE = [
  { name: '紅隊', color: '#c62828', dark: '#7f1010', num: '#ffffff', trim: '#ffffff', ui: '#c62828' },
  { name: '藍隊', color: '#1d3f91', dark: '#0f2257', num: '#ffffff', trim: '#f2c14e', ui: '#1d3f91' },
  { name: '綠隊', color: '#1b7a3e', dark: '#0d4421', num: '#ffffff', trim: '#ffffff', ui: '#1b7a3e' },
  { name: '紫隊', color: '#5b2a86', dark: '#32134f', num: '#ffffff', trim: '#f2c14e', ui: '#5b2a86' },
  { name: '黑隊', color: '#1e1e1e', dark: '#000000', num: '#ffffff', trim: '#e53935', ui: '#2a2a2a' },
  { name: '金隊', color: '#d4a017', dark: '#8a6508', num: '#1c1c1c', trim: '#1c1c1c', ui: '#b8860b' },
  { name: '白隊', color: '#eeeeee', dark: '#b0b0b0', num: '#1d3f91', trim: '#1d3f91', ui: '#6b7280' },
  { name: '青隊', color: '#0b8f8a', dark: '#065450', num: '#ffffff', trim: '#d9fff6', ui: '#0b8f8a' },
];
export const POS_NAMES = ['PG', 'SG', 'SF', 'PF', 'C'];
