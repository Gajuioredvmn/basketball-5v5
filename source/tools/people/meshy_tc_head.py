# 台中隊：光頭素體的頭（正面特寫）。每一位的臉型、鼻子、眼睛、膚色都要明顯不同
import sys; sys.path.insert(0,'.'); sys.path.append('../hs'); from ms import create
src=open('../hs/head.py').read(); i=src.index('BASE=('); exec(src[i:src.index('P={')])
P={
 'j1':"24 years old. Lean oval face with a long straight nose, calm half-lidded single-fold eyes, very straight flat thin eyebrows, thin closed lips, small round ears lying flat, narrow jaw, light beige skin, clean-shaven, faint acne marks on the temples.",
 'j2':"26 years old. Triangular face with a wide forehead and narrow chin, big slightly bulging bright eyes, short thick eyebrows raised high, small upturned nose, wide mouth with a prominent cupid's bow, protruding ears, medium tan skin, clean-shaven.",
 'j3':"31 years old team captain. Rugged square face, deep vertical crease between the eyebrows, steady intense deep-set eyes, thick low eyebrows, strong wide nose, short full black beard along the jaw and mustache, scar through the right eyebrow, dark sun-tanned skin.",
 'j4':"27 years old. Big heavy oval face with a thick neck, wide flat cheekbones, small deep-set eyes far apart, sparse eyebrows, broad fleshy nose, very thick lips, heavy rounded jaw, warm brown skin, clean-shaven.",
 'j5':"25 years old giant. Extremely angular stone-like face, very prominent brow ridge, huge square chin with a cleft, long flat cheeks, narrow expressionless eyes, bushy eyebrows almost touching the eyes but clearly separated from each other, long thick nose, large ears, pale skin, clean-shaven.",
 'j6':"19 years old. Small narrow impish face with a pointed chin, mischievous upturned eyes, thin arched eyebrows, short pointed nose, slightly crooked grin-like mouth while closed, light freckles, large ears sticking out, fair skin, clean-shaven.",
 'j7':"29 years old. Long oval face with high cheekbones, tired gentle double-lid eyes with dark circles, medium soft eyebrows, slender slightly bent nose, thin mustache and light goatee, olive skin.",
 'j8':"23 years old, of Taiwanese indigenous Paiwan descent. Wide strong handsome face, very large dark almond eyes with thick eyelashes, thick curved eyebrows, broad straight nose, full lips, rounded square chin, deep brown skin, clean-shaven.",
 'j9':"30 years old. Slightly egg-shaped face with a high receding hairline shadow, small round eyes with monolids, thin short eyebrows, long philtrum, small nose with a round tip, soft chin, neat circle beard around the mouth, pinkish light skin.",
 'j10':"28 years old. Massive round bulldog-like face with heavy jowls, thick rolls at the neck, low frowning thick eyebrows, small sharp eyes, very broad short nose, downturned mouth corners, stubble all over the jaw, ruddy tan skin.",
}
if __name__=='__main__':
    for n in sys.argv[1:] or P: create(n+'_hd','text-to-image','--ai-model','nano-banana-pro','--prompt',BASE.format(d=P[n]),'--aspect-ratio','3:4','--background','opaque')
