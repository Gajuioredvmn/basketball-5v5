import sys; sys.path.insert(0,"."); sys.path.append("../hs")
from ms import create
B="Tattoo flash sheet artwork, pure solid black ink on a completely plain pure white background, clean crisp confident linework with fine dotwork shading, high contrast, single design centered, flat 2D, no skin, no body, no text, no letters, no frame, no watermark. "
P={'tat_n2':B+"Design: a tall slender vertical composition of flowing five-line music staff ribbons twisting upward, a few hand-drawn music notes, a treble clef in the middle and one small five-point star at the top, elegant fine line tattoo.",
 'tat_n5':B+"Design: two fancy goldfish with long flowing veil tails swimming around each other in a circle, with small water ripples and three round bubbles, bold Japanese-style line tattoo, a vertical composition.",
 'tat_n6':B+"Design: three rolling six-sided dice tumbling, a small fan of two playing cards behind them and little motion lines, playful bold line tattoo.",
 'tat_n9':B+"Design: a mechanical composition of interlocking gears, one vintage car piston and a crossed wrench, bold clean engineering line tattoo, a vertical composition.",
 'tat_y3':B+"Design: a wide band wrapping horizontally, made of a steep mountain ridge skyline with layered marble cliff strata lines and a soaring eagle in the middle, seamless repeating left to right, original pattern.",
 'tat_y7':B+"Design: a sea turtle seen from above swimming upward through curling ocean waves, its shell decorated with simple flower petals, relaxed surf style line tattoo, a vertical composition.",
 'tat_y8':B+"Design: an old ship anchor with a rope winding around it and a nautical compass rose behind it, two small seagulls above, classic sailor tattoo, a vertical composition.",
 'tat_y10':B+"Design: a large charging Formosan black bear head seen from the front with a stern stare and thick fur strokes, two crossed wood-chopping axes below it, bold blackwork tattoo."}
for k,p in P.items(): create(k,'text-to-image','--ai-model','nano-banana-pro','--prompt',p,'--aspect-ratio','16:9' if k=='tat_y3' else '9:16' if k in('tat_n2',) else '3:4','--background','opaque')
