# 檢查錄音：辨識文字、情緒、音高與音量變化
import sys, numpy as np, soundfile as sf, librosa, sherpa_onnx
R = None
def asr(x, sr):
    global R
    if R is None: R = sherpa_onnx.OfflineRecognizer.from_sense_voice(model='sv/model.int8.onnx', tokens='sv/tokens.txt', num_threads=2, use_itn=True, language='zh')
    s = R.create_stream(); s.accept_waveform(sr, x.astype('f4')); R.decode_stream(s); r = s.result; return r.text, getattr(r, 'emotion', ''), getattr(r, 'event', '')
def f0(x, sr):
    f, v, p = librosa.pyin(x.astype('f4'), fmin=70, fmax=700, sr=sr, frame_length=1024, hop_length=256); return f
if __name__ == '__main__':
    for p in sys.argv[1:]:
        x, sr = sf.read(p); f = f0(x, sr); e = librosa.feature.rms(y=x.astype('f4'), frame_length=1024, hop_length=256)[0]; n = len(f); t, em, ev = asr(x, sr); print(p, round(len(x) / sr, 1), 's', em, ev, t)
        S = 12; print('   F0', [int(np.nanmedian(f[i * n // S:(i + 1) * n // S])) if np.isfinite(f[i * n // S:(i + 1) * n // S]).sum() > 3 else 0 for i in range(S)], ' dB', [int(20 * np.log10(e[i * n // S:(i + 1) * n // S].max() + 1e-5)) for i in range(S)], 'peak', round(abs(x).max(), 2))
