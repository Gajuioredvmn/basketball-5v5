# 新竹隊：光頭素體的頭（正面特寫）。身體沿用 Blender 素體，只有頭用這裡的
import subprocess, json, sys, os; from team import M
BASE=("Photorealistic studio head-and-neck reference photo for a 3D head scan. ONE Taiwanese man, professional basketball player, an ordinary real person with a very distinctive, memorable, slightly asymmetrical face (NOT a fashion model, not idealised). {d} "
 "Strict straight-on frontal view at eye level, long telephoto lens, no perspective distortion, head perfectly upright and centred, calm neutral expression, mouth closed, eyes open looking straight into the camera, both ears fully visible, bare neck and the top of bare shoulders visible, no clothing visible. "
 "His head is COMPLETELY SHAVED: smooth natural round scalp with only a faint even stubble shadow showing his natural hairline, absolutely no hair on the head, no headband, no hat, no jewelry, no tattoos. Two separate eyebrows with clean bare skin between them, natural eyelashes. "
 "The whole head from the top of the skull to the collarbones is inside the frame with some margin. Flat even soft lighting with no shadows and no shiny highlights, plain light gray seamless background, sharp focus, realistic skin texture with visible pores and small natural blemishes. No text, no logos.")
P={
 'h1':"23 years old. Soft egg-shaped face, high forehead, large clear double-lid eyes set wide apart, gently curved medium eyebrows, small straight nose, slightly upturned mouth corners, small mole on the right cheek, ears that stick out a little, fair skin, clean-shaven.",
 'h2':"27 years old. Long narrow sharp face, very narrow single-lid eyes slanting upward, thin high arched eyebrows, long high-bridged slightly hooked nose, thin wide lips, hollow cheeks, pointed chin, thin mustache and a small chin tuft, light tan skin.",
 'h3':"25 years old, of Taiwanese indigenous Atayal descent. Strong handsome face with big deep-set round eyes, heavy brow ridge, very thick straight dark eyebrows, broad defined nose, full lips, strong square chin with a cleft, brown tanned skin, clean-shaven.",
 'h4':"30 years old. Very wide square face with a massive jaw, flat broad nose, small calm eyes with puffy lids, bushy straight eyebrows, thick neck, short dense neatly trimmed black beard and mustache, warm tan skin.",
 'h5':"26 years old. Extremely long rectangular face, very long chin, long nose, small close-set sleepy eyes, sparse short eyebrows, big ears, high forehead, prominent cheekbones, slightly pockmarked cheeks, healthy light beige skin with a natural rosy warmth, clean-shaven.",
 'h6':"20 years old. Small round baby face with chubby cheeks, very big round bright eyes, short thick rounded eyebrows, tiny button nose, small full lips, dimples, freckles across the nose, fair rosy skin, clean-shaven.",
 'h7':"22 years old. Delicate narrow heart-shaped face with a small pointed chin, soft downturned droopy eyes with long eyelashes, faint thin eyebrows, slender small nose, pale skin, tear mole under the left eye, clean-shaven.",
 'h8':"28 years old. Fierce diamond-shaped face with extremely prominent high cheekbones, sunken cheeks, upturned fox-like eyes, thick sharply angled eyebrows with a small shaved slit in the left one, wide flared nostrils, scar on the chin, goatee, dark tanned skin.",
 'h9':"32 years old athlete in his prime, black stubble. Tough trapezoid face wider at the jaw, a crooked once-broken nose, hooded single-lid eyes, heavy low straight black eyebrows, slight smile lines, short even black stubble beard along the jaw, firm healthy medium skin.",
 'h10':"29 years old. Very round chubby jolly face with a double chin, tiny smiling crescent eyes, short light eyebrows, very wide short nose, thick lips, big soft cheeks, thick neck, tan skin with rosy cheeks, thin mustache.",
}
if __name__=='__main__':
    f='ids.json'; ids=json.load(open(f))
    for n in sys.argv[1:]:
        out=subprocess.run([M,'text-to-image','create','--ai-model','nano-banana-pro','--prompt',BASE.format(d=P[n]),'--aspect-ratio','3:4','--background','opaque','--format','json','--no-update-check'],capture_output=True,text=True).stdout; j=json.loads(out); t=(j.get('result') or {}).get('task_id'); print(n,j.get('ok'),t,j.get('error'))
        if t: ids[n+'_hd']=t; json.dump(ids,open(f,'w'),indent=1)
