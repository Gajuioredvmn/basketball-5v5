# 觀眾、記錄台、攝影記者的去背素材（綠幕）
import subprocess, json, sys, pipe, threading, os, urllib.request
G = " Every person is completely separated from the neighbours by a wide empty gap, no overlapping, all at the same scale, evenly spaced. No chairs, no furniture, no props on the ground. Flat even frontal lighting, no cast shadows. The background is one perfectly flat solid pure chroma-key green (#00FF00) everywhere. Nobody wears anything green. No text, no numbers, no logos."
SIT = "Photorealistic sprite sheet photo: ONE horizontal row of exactly 8 different Taiwanese basketball fans, each person in a natural sitting posture on an invisible seat, front view facing the camera straight-on at eye level, whole body visible from hair to shoes, knees bent, feet on the same baseline. "
UP = "Photorealistic sprite sheet photo: ONE horizontal row of exactly 8 different Taiwanese basketball fans standing up and cheering wildly, front view facing the camera straight-on at eye level, whole body visible from raised hands to shoes, feet on the same baseline. "
P = {
 'cw1': SIT + "Mixed men and women aged 18 to 60, watching a game calmly: hands on lap, one holding a paper cup, one holding a phone, one with folded arms, one clapping. Varied casual clothes: red hoodie, navy jacket, white T-shirt, black sweater, yellow top, grey cardigan, denim jacket, purple shirt; two wear caps." + G,
 'cw2': SIT + "Two young couples, one middle-aged father, one grandmother, one teenager boy, one office worker with loosened tie. Relaxed attentive faces, hands on lap or holding snacks. Varied clothes: white, red, blue, beige, black, orange, pink, brown." + G,
 'cw3': SIT + "University students and office workers leaning forward, focused and excited expressions, elbows on knees or hands together. Varied clothes: blue jersey-like plain top, red plain top, white shirt, black hoodie, light grey hoodie, mustard sweater, maroon jacket, sky blue shirt." + G,
 'cw4': UP + "Mixed men and women aged 18 to 50: both arms raised, clapping above the head, fists pumping, holding plain red inflatable thunder sticks, shouting with open mouth. Varied casual clothes: red, navy, white, black, yellow, grey, denim, purple; two wear caps." + G,
 'cw5': UP + "Young adults and families: jumping, arms wide open, clapping, pointing forward, holding plain blue inflatable thunder sticks, big smiles. Varied clothes: white, red, blue, beige, black, orange, pink, brown." + G,
 'cw6': UP + "University students and office workers: fist in the air, both hands up, clapping, hands around mouth shouting, waving a plain white towel. Varied clothes: blue plain top, red plain top, white shirt, black hoodie, light grey hoodie, mustard sweater, maroon jacket, sky blue shirt." + G,
 'cw7': "Photorealistic sprite sheet photo: ONE horizontal row of exactly 8 different East Asian people, front view facing the camera straight-on, whole body visible. The first 4 are basketball scorer's table officials sitting in a natural sitting posture on invisible seats, wearing dark navy blazers and white shirts, two of them wearing broadcast headsets, hands resting in front as if on a table. The last 4 are professional sports photographers sitting cross-legged low on the floor wearing black clothes and plain grey vests, each holding a big black camera with a long telephoto lens in front of the face." + G,
}
def one(n):
    d = pipe.ids()
    if n + '_img' not in d:
        j = pipe.call('text-to-image', 'create', '--ai-model', 'nano-banana-pro', '--prompt', P[n], '--aspect-ratio', '16:9', '--async')
        if not j.get('ok'): return print(n, j.get('error'))
        pipe.put(n + '_img', j['result']['submission']['task_id']); d = pipe.ids()
    if pipe.wait('text-to-image', d[n + '_img'], n + '_img.json'):
        t = json.load(open(n + '_img.json')); s = json.dumps(t); import re; u = re.findall(r'https://[^"\\ ]+?\.(?:png|jpg|jpeg|webp)[^"\\ ]*', s)[0]; r = pipe.call('download', '--task-json', n + '_img.json', '--asset', 'result.image_urls[0]', '--output', f'img/{n}.png'); print(n, r.get('ok'), r.get('error'), os.path.exists(f'img/{n}.png'))
T = [threading.Thread(target=one, args=(n,)) for n in (sys.argv[1:] or P)]; [t.start() for t in T]; [t.join() for t in T]
