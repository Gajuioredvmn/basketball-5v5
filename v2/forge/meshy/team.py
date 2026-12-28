# 新竹隊：10 位球員的光頭素體參考圖（髮片之後在 Blender 另外接）
import subprocess, json, sys, os
M='/home/claude/work/meshy.sh'
BASE=("Photorealistic full-body character reference photo of ONE young East Asian (Taiwanese) man, professional basketball player. Front view, standing straight in a clean A-pose: both arms straight and held about 40 degrees away from the body, palms turned inward facing the thighs with thumbs pointing forward (the thumb side of each hand is what the camera sees, palms are NOT visible), relaxed clearly separated fingers, legs straight, feet shoulder-width apart pointing forward, looking straight at the camera with a calm neutral face, mouth closed, both ears fully visible. "
 "His head is COMPLETELY SHAVED BALD: smooth round natural scalp with only a very faint even stubble shadow, absolutely no hair on the head, no headband, no hat. He keeps natural eyebrows and eyelashes. The whole body is visible from the top of the head to the soles of the shoes with some margin. {d} "
 "He wears a plain solid white sleeveless basketball jersey (loose fit, round neck, not tucked in too tight), plain solid white loose knee-length basketball shorts, white crew socks and {s}. The sneakers are completely blank and unbranded: no swoosh, no jumpman, no symbols anywhere. Absolutely no logos, no brand marks, no text, no numbers, no stripes, no jewelry, no tattoos. Even soft studio lighting without harsh shadows, plain light gray seamless background, sharp focus, realistic skin texture with pores.")
P={
 'h1':("He is a 183 cm tall point guard, lean and light with quick legs; friendly intelligent face, soft oval face shape, clear double-lid eyes, straight medium eyebrows, small nose, clean-shaven, fair skin.","plain white low-top basketball sneakers with teal soles"),
 'h2':("He is a 188 cm tall shooting guard, slim with long arms; cool sharp face, narrow single-lid eyes, high arched eyebrows, straight high nose bridge, thin lips, faint mustache and chin stubble, light tan skin.","plain matte black low-top basketball sneakers with white soles"),
 'h3':("He is a 196 cm tall small forward, balanced athletic build; handsome calm face, slightly long face, deep-set eyes, thick straight eyebrows, defined jawline, clean-shaven, medium skin tone.","plain white high-top basketball sneakers with gum soles"),
 'h4':("He is a 204 cm tall power forward, long and strong with wide shoulders; broad square face, thick eyebrows, wide nose, short neatly trimmed full black beard, warm tan skin.","plain light gray high-top basketball sneakers with teal soles"),
 'h5':("He is a 212 cm tall center, huge with thick neck and very broad shoulders; long rectangular face, heavy brow, small eyes, strong cheekbones, big jaw, clean-shaven, tanned skin.","plain matte black high-top basketball sneakers with teal soles"),
 'h6':("He is a 178 cm tall point guard, compact and springy with strong calves; round baby face, big bright eyes, short thick eyebrows, button nose, full cheeks, clean-shaven, fair skin.","plain bright teal low-top basketball sneakers with white soles"),
 'h7':("He is a 190 cm tall shooting guard, slim; gentle shy face, narrow oval face with pointed chin, downturned mild eyes, thin eyebrows, slender nose, clean-shaven, fair skin.","plain white low-top basketball sneakers with light gray soles"),
 'h8':("He is a 197 cm tall small forward, wiry and explosive with defined arms; bold confident face, diamond face shape with prominent cheekbones, fierce upturned eyes, thick angled eyebrows with a small notch in the left eyebrow, small goatee, darker tan skin.","plain white high-top basketball sneakers with black soles"),
 'h9':("He is a 206 cm tall power forward, powerful with thick arms; serious mature face, 32 years old, square jaw, crow's feet, single-lid eyes, heavy straight eyebrows, light beard stubble, medium skin tone.","plain matte black high-top basketball sneakers with white soles"),
 'h10':("He is a 209 cm tall center, heavy and wide with a big chest and thick legs; round jolly face, chubby cheeks, small smiling eyes, short broad nose, light mustache, tan skin.","plain dark gray high-top basketball sneakers with white soles"),
}
if __name__=='__main__':
    f='ids.json'; ids=json.load(open(f)) if os.path.exists(f) else {}
    for n in sys.argv[1:]:
        d,s=P[n]; out=subprocess.run([M,'text-to-image','create','--ai-model','nano-banana-pro','--prompt',BASE.format(d=d,s=s),'--aspect-ratio','3:4','--background','opaque','--format','json','--no-update-check'],capture_output=True,text=True).stdout
        j=json.loads(out); r=j.get('result') or {}; t=r.get('task_id') or (r.get('submission') or {}).get('task_id') or (r.get('task') or {}).get('id') or r.get('id'); print(n,j.get('ok'),t,j.get('error')); 
        if not t: print(out[:600]); break
        ids[n+'_img']=t; json.dump(ids,open(f,'w'),indent=1)
