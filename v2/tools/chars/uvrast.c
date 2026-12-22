// 在貼圖座標上畫三角形，內插每個頂點的屬性（位置、法線、區域權重…）
#include <math.h>
#include <string.h>
void rast(int nt, const unsigned *idx, const float *uv, const float *att, int k, int W, int H, float *out, unsigned char *cov) {
  for (int t = 0; t < nt; t++) {
    const unsigned *I = idx + t * 3; float x[3], y[3];
    for (int i = 0; i < 3; i++) { x[i] = uv[I[i] * 2] * W - .5f; y[i] = uv[I[i] * 2 + 1] * H - .5f; }
    float ar = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0]); if (fabsf(ar) < 1e-9f) continue;
    int x0 = (int)floorf(fminf(x[0], fminf(x[1], x[2]))) - 1, x1 = (int)ceilf(fmaxf(x[0], fmaxf(x[1], x[2]))) + 1, y0 = (int)floorf(fminf(y[0], fminf(y[1], y[2]))) - 1, y1 = (int)ceilf(fmaxf(y[0], fmaxf(y[1], y[2]))) + 1;
    if (x0 < 0) x0 = 0; if (y0 < 0) y0 = 0; if (x1 > W - 1) x1 = W - 1; if (y1 > H - 1) y1 = H - 1;
    for (int py = y0; py <= y1; py++) for (int px = x0; px <= x1; px++) {
      float a = ((x[1] - px) * (y[2] - py) - (x[2] - px) * (y[1] - py)) / ar, b = ((x[2] - px) * (y[0] - py) - (x[0] - px) * (y[2] - py)) / ar, c = 1 - a - b;
      float m = fminf(a, fminf(b, c)); int in = m >= 0; float tol = -0.75f * 1.4142f * (fabsf(x[1]-x[0])+fabsf(y[1]-y[0])+fabsf(x[2]-x[0])+fabsf(y[2]-y[0])) / fabsf(ar); if (tol < -.6f) tol = -.6f;
      int o = py * W + px; if (!in && (cov[o] || m < tol)) continue; if (in && cov[o] == 2) continue;
      cov[o] = in ? 2 : 1; for (int j = 0; j < k; j++) out[o * k + j] = a * att[I[0] * k + j] + b * att[I[1] * k + j] + c * att[I[2] * k + j];
    } } }
// 量測地距離（沿網格走）：從種子點開始的最短路徑
#include <stdlib.h>
void geod(int n, const int *st, const int *adj, const float *len, const int *seeds, int ns, float *d) {
  for (int i = 0; i < n; i++) d[i] = 1e9f; int *q = malloc(sizeof(int) * (n + 1)); char *in = calloc(n, 1); int h = 0, c = 0;
  for (int i = 0; i < ns; i++) { d[seeds[i]] = 0; q[(h + c++) % (n + 1)] = seeds[i]; in[seeds[i]] = 1; }
  while (c) { int u = q[h]; h = (h + 1) % (n + 1); c--; in[u] = 0; for (int e = st[u]; e < st[u + 1]; e++) { int v = adj[e]; float nd = d[u] + len[e]; if (nd < d[v] - 1e-7f) { d[v] = nd; if (!in[v]) { in[v] = 1; q[(h + c++) % (n + 1)] = v; } } } }
  free(q); free(in); }
