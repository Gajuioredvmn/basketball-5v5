import pipe, sys, json, subprocess, os, threading
def one(n):
    d = pipe.ids(); 
    if pipe.wait('text-to-image', d[n + '_img'], n + '_img.json'):
        j = json.load(open(n + '_img.json')); t = j.get('task') or j.get('result', {}).get('task') or j; u = (t.get('result') or t).get('image_urls') or t.get('image_urls'); print(n, 'ok', (u or ['?'])[0][:80] if u else list(t)[:12])
T = [threading.Thread(target=one, args=(n,)) for n in sys.argv[1:]]
[t.start() for t in T]; [t.join() for t in T]
