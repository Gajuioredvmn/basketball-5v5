import subprocess, json, sys, os
BASE = ("Photorealistic full-body character reference photo of ONE young East Asian man, professional basketball player. Front view, standing straight in a clean A-pose: "
 "both arms straight and held about 40 degrees away from the body, palms turned inward facing the thighs with thumbs pointing forward (the thumb side of each hand is what the camera sees, palms are NOT visible), relaxed clearly separated fingers, legs straight, feet shoulder-width apart pointing forward, looking straight at the camera with a calm neutral face, mouth closed. "
 "The whole body is visible from the top of the hair to the soles of the shoes with some margin. {d} "
 "He wears a plain solid white sleeveless basketball jersey (loose fit, round neck, not tucked in too tight), plain solid white loose knee-length basketball shorts, white crew socks and {s}. "
 "The sneakers are completely blank and unbranded: no swoosh, no jumpman, no symbols anywhere. Absolutely no logos, no brand marks, no text, no numbers, no stripes, no jewelry. Even soft studio lighting without harsh shadows, plain light gray seamless background, sharp focus, realistic skin texture.")
P = {
 'p1': ("He is a 183 cm tall point guard with a lean, quick, wiry athletic build and defined arms and calves; short black hair with a textured fringe and faded sides, youthful face, thin eyebrows.", "white low-top basketball sneakers with black soles"),
 'p2': ("He is a 185 cm tall point guard, lean and wiry with defined shoulders; medium-length black hair pulled back into a small tight bun, a thin plain black elastic headband, narrow face, very light mustache, slightly tanned skin.", "plain matte black low-top basketball sneakers with white soles"),
 'p3': ("He is a 190 cm tall shooting guard with a slim athletic build and long arms; short textured hair dyed ash brown with faded sides, slim oval face, clean-shaven, fair skin.", "plain light gray basketball sneakers with white soles"),
 'p4': ("He is a 192 cm tall shooting guard with a well-trained athletic build; black two-block haircut with a side part, clean-shaven handsome face; he wears one plain black compression sleeve covering his right arm from upper arm to wrist.", "plain white basketball sneakers with light gum soles"),
 'p5': ("He is a 198 cm tall small forward, long-limbed, toned and strong; short spiky black hair and a plain solid white sports headband around his forehead, sharp cheekbones, clean-shaven, tanned skin.", "plain white high-top basketball sneakers with black soles"),
 'p6': ("He is a 196 cm tall small forward with a powerful athletic build and strong shoulders; black buzz cut, small goatee, darker tanned skin, confident eyes.", "plain matte black high-top basketball sneakers with black soles"),
 'p7': ("He is a 203 cm tall power forward, very muscular with thick arms and chest and strong legs; short curly permed black hair, light stubble, tanned skin, strong jaw; plain white wristband on left wrist.", "plain white high-top basketball sneakers with gray soles"),
 'p8': ("He is a 205 cm tall power forward, long-limbed and muscular with broad shoulders; neat black crew cut, clean-shaven, long face, medium skin tone.", "plain dark gray high-top basketball sneakers with white soles"),
 'c1': ("He is a 211 cm tall center with a very big, broad-shouldered, heavily muscled body, long arms, large hands and thick legs; very short black buzz cut, square jaw, light beard stubble, single-lid eyes.", "plain white high-top basketball sneakers with black soles"),
 'c2': ("He is a 213 cm tall center, huge and heavy with a thick strong torso, wide back, big arms and thick legs; short black hair slicked back, short trimmed full beard, broad face, tanned skin.", "plain matte black high-top basketball sneakers with white soles"),
}
def run(name):
    d, s = P[name]
    out = subprocess.run(['./m.sh', 'text-to-image', 'create', '--ai-model', 'nano-banana-pro', '--prompt', BASE.format(d=d, s=s), '--aspect-ratio', '3:4', '--async'], capture_output=True, text=True).stdout
    j = json.loads(out); print(name, j.get('ok'), (j.get('result') or {}).get('submission'), j.get('error'))
    return j
if __name__ == '__main__':
    ids = json.load(open('ids.json')) if os.path.exists('ids.json') else {}
    for n in sys.argv[1:]:
        j = run(n); ids[n + '_img'] = j['result']['submission']['task_id']
    json.dump(ids, open('ids.json', 'w'), indent=1)
