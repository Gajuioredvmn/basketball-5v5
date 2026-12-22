# 第二批：十位替補球員、裁判、教練、啦啦隊、吉祥物
import gen_img as g, json, os, subprocess, sys, threading
g.P.update({
 'q1': ("He is a 180 cm tall point guard, compact and very quick with strong legs; short black hair with a zigzag line shaved into the faded side, round youthful face, clean-shaven, fair skin.", "plain white low-top basketball sneakers with white soles"),
 'q2': ("He is a 188 cm tall guard with a slim build; long wavy black hair down to his jaw held back by a thin plain black headband, light goatee, narrow eyes, tanned skin.", "plain matte black low-top basketball sneakers with gum soles"),
 'q3': ("He is a 193 cm tall shooting guard with long arms and a lean body; short bleached platinum blond hair with dark roots, sharp face, clean-shaven, fair skin.", "plain white high-top basketball sneakers with gray soles"),
 'q4': ("He is a 191 cm tall wing player with a solid athletic build; black hair parted in the middle falling to the eyebrows, gentle face, slight mustache stubble, medium skin tone; one plain white compression sleeve covering his left arm from upper arm to wrist.", "plain dark gray low-top basketball sneakers with white soles"),
 'q5': ("He is a 199 cm tall small forward, lean and long-limbed; black cornrow braids tied at the back, high cheekbones, clean-shaven, darker tanned skin.", "plain white high-top basketball sneakers with black soles"),
 'q6': ("He is a 197 cm tall small forward, thick shoulders and strong arms; short black mohawk-style haircut with shaved sides, thick eyebrows, chin stubble, tanned skin.", "plain matte black high-top basketball sneakers with white soles"),
 'q7': ("He is a 204 cm tall power forward, wide chest and strong legs; short messy dark brown hair, wide friendly face, light stubble, fair skin; plain black knee sleeve on the right knee.", "plain light gray high-top basketball sneakers with black soles"),
 'q8': ("He is a 206 cm tall power forward, long-limbed with strong forearms; black hair in a slicked side part, thin face, clean-shaven, medium skin tone; plain white protective knee pads just below the shorts on both knees.", "plain white high-top basketball sneakers with white soles"),
 'k1': ("He is a 210 cm tall center, very tall and lean with long arms and legs; shaggy medium-length black hair, long face, clean-shaven, fair skin.", "plain matte black high-top basketball sneakers with black soles"),
 'k2': ("He is a 214 cm tall center, enormous with a barrel chest, thick neck and heavy legs; completely shaved bald head, thick black mustache, tanned skin.", "plain white high-top basketball sneakers with black soles"),
})
POSE = ("Front view, standing straight in a clean A-pose: both arms straight and held about 40 degrees away from the body, palms turned inward facing the thighs with thumbs pointing forward, relaxed clearly separated fingers, legs straight, feet shoulder-width apart pointing forward, looking straight at the camera, mouth closed. The whole body is visible from the top of the hair to the soles of the shoes with some margin. ")
END = " Absolutely no logos, no brand marks, no text, no numbers. Even soft studio lighting without harsh shadows, plain light gray seamless background, sharp focus, realistic skin texture."
S = {
 'rf': "Photorealistic full-body character reference photo of ONE East Asian man, 42 years old, professional basketball referee, 178 cm tall, fit, neat short black hair with a little gray. " + POSE + "He wears a plain light gray short-sleeve referee shirt with black shoulders and black side panels, plain black trousers with a black belt, plain black leather sneakers, and a small black whistle on a black lanyard around his neck." + END,
 'co1': "Photorealistic full-body character reference photo of ONE East Asian man, 55 years old, professional basketball head coach, 180 cm tall, slightly stocky, short gray hair, serious experienced face, clean-shaven. " + POSE + "He wears a well-fitted dark navy suit jacket and trousers with an open-collar white dress shirt without a tie, black leather shoes." + END,
 'co2': "Photorealistic full-body character reference photo of ONE East Asian man, 48 years old, professional basketball head coach, 176 cm tall, lean, black hair combed back, thin rimless glasses, short beard. " + POSE + "He wears a plain charcoal quarter-zip knit pullover, plain light gray chino trousers, white plain sneakers." + END,
 'ch1': "Photorealistic full-body character reference photo of ONE East Asian adult woman, 26 years old, professional basketball cheerleader, 168 cm tall, athletic, friendly smile, long black hair in a high ponytail with a plain white ribbon. " + POSE + "She wears a sporty modest white and royal blue sleeveless cheerleading top that fully covers the torso, a white pleated knee-length-above skirt with blue trim over black sport shorts, white crew socks and white sneakers." + END,
 'ch2': "Photorealistic full-body character reference photo of ONE East Asian adult woman, 27 years old, professional basketball cheerleader, 170 cm tall, athletic, friendly smile, shoulder-length dark brown bob hair. " + POSE + "She wears a sporty modest white and royal blue sleeveless cheerleading top that fully covers the torso, a white pleated knee-length-above skirt with blue trim over black sport shorts, white crew socks and white sneakers." + END,
 'ms': "Full-body character reference of ONE original basketball team mascot costume: a chubby cheerful cartoon mountain bear plush suit with fluffy black fur, a big cream-white crescent shape on the chest, round ears, big friendly round eyes, small smile, large soft paws with clearly separated thick fingers, large soft feet, wearing a plain royal blue headband. " + POSE.replace('relaxed clearly separated fingers, ', '') + " Original design, no logos, no text. Even soft studio lighting, plain light gray seamless background, sharp focus.",
}
def run(n):
    if n in g.P: return g.run(n)
    out = subprocess.run(['./m.sh', 'text-to-image', 'create', '--ai-model', 'nano-banana-pro', '--prompt', S[n], '--aspect-ratio', '3:4', '--async'], capture_output=True, text=True).stdout; j = json.loads(out); print(n, j.get('ok'), j.get('error')); return j
STR = 'IMPORTANT POSE: exact A-pose like a 3D character sheet, body perfectly frontal and symmetrical, both arms raised sideways and held far away from the torso at 45 degrees so that a very large empty gap is visible between each arm and the body. '
g.BASE2 = g.BASE
if __name__ == '__main__' and '--strong' in sys.argv:
    sys.argv.remove('--strong'); g.BASE = STR + g.BASE
    for k in S: S[k] = STR + S[k]
if __name__ == '__main__':
    ids = json.load(open('ids.json'))
    for n in sys.argv[1:]:
        j = run(n); ids[n + '_img'] = j['result']['submission']['task_id']; json.dump(ids, open('ids.json', 'w'), indent=1)
