from ms import create
B="Tattoo flash sheet artwork, pure solid black ink on a completely plain pure white background, clean crisp confident linework with fine dotwork shading, high contrast, single design centered, flat 2D, no skin, no body, no text, no letters, no frame, no watermark. "
P={'tat_j3':B+"Design: a powerful tiger head seen from the front with a calm fierce stare, thick black stripes, framed below by two crossed boxing gloves hanging from their laces.",
 'tat_j7':B+"Design: a tall slender vertical composition of one tea plant branch with pointed tea leaves, two small tea blossoms and thin curling steam rising between the leaves, delicate botanical illustration.",
 'tat_j8':B+"Design: a wide band wrapping horizontally, made of bold geometric triangles on the top edge and stylised rolling ocean waves with a rising sun with short rays in the middle, seamless repeating left to right, original pattern.",
 'tat_j10':B+"Design: a cheerful smiling shiba inu dog head with its tongue slightly out, round cheeks, a small paw print and a tiny bone beneath it, bold cute line tattoo."}
for k,p in P.items(): create(k,'text-to-image','--ai-model','nano-banana-pro','--prompt',p,'--aspect-ratio','16:9' if k=='tat_j8' else '3:4' if k!='tat_j7' else '9:16','--background','opaque')
