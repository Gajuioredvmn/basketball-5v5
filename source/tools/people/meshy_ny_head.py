# 台南（n1～n10）、花蓮（y1～y10）：光頭素體的頭
import sys; sys.path.insert(0,'.'); sys.path.append('../hs'); from ms import create
src=open('../hs/head.py').read(); i=src.index('BASE=('); exec(src[i:src.index('P={')])
P={
 'n1':"25 years old. Gentle long egg-shaped face, soft round monolid eyes, faint straight eyebrows, medium rounded nose, slightly thick lower lip, small receding chin, ears close to the head, light beige skin with a few freckles, clean-shaven.",
 'n2':"27 years old superstar. Extremely handsome striking V-shaped face, sharp jawline, piercing almond double-lid eyes with long lashes, strong straight well-shaped eyebrows, high straight nose bridge, well-defined lips, small beauty mark beside the left corner of the mouth, smooth light skin, clean-shaven.",
 'n3':"24 years old. Short wide heart-shaped face with very broad cheekbones, large upturned cat-like eyes, thin sharply arched eyebrows, flat small nose, wide thin smiling mouth kept closed, dimples, tan skin, clean-shaven.",
 'n4':"31 years old. Long horse-like face with a very long philtrum and long flat chin, small droopy eyes with bags underneath, thick short eyebrows sloping down at the outer ends, big fleshy nose, long ears, warm beige skin, thin chinstrap beard.",
 'n5':"28 years old giant. Pear-shaped heavy face much wider at the jaw than at the forehead, tiny calm eyes, very thick straight eyebrows, broad flat nose, thick neck, double chin, even walnut brown skin with no spots, no dots and no markers on the face, short curly full beard.",
 'n6':"20 years old. Tiny triangular fox-like face, narrow slit eyes slanting strongly upward, short light eyebrows, sharp small pointed nose, thin lips, pointed chin, prominent pointed ears, pale skin, clean-shaven.",
 'n7':"29 years old. Neat rectangular bookish face, slightly protruding front mouth, tired kind single-lid eyes, medium straight eyebrows, narrow long nose, faint shadow of a shaved beard, fair skin with rosy cheeks.",
 'n8':"26 years old. Hollow gaunt athletic face with deep nasolabial folds, big intense deep-set eyes, bushy wild eyebrows, prominent aquiline nose, strong pointed chin with goatee, a scar on the left cheek, bronze tan skin.",
 'n9':"30 years old. Big square boxy face with very wide jaw and cauliflower ears, flat wide nose, narrow puffy eyes, heavy straight eyebrows, thick short neck, small scar on the lip, medium tan skin, black stubble.",
 'n10':"33 years old. Very round moon face with puffy cheeks and a big double chin, cheerful squinting eyes, thin short eyebrows, wide round nose, thick mustache curled slightly at both ends, tan ruddy skin.",
 'y1':"26 years old, of Taiwanese indigenous Amis descent. Bright friendly oval face, big sparkling deep-set double-lid eyes with thick lashes, thick arched eyebrows, straight broad nose, full lips, small cleft chin, warm brown skin, clean-shaven.",
 'y2':"23 years old. Pale long narrow face with a high forehead, sleepy hooded double-lid eyes, straight light brown-black eyebrows, long thin nose, small mouth with full lips, soft jaw, very fair skin, clean-shaven.",
 'y3':"28 years old, of Taiwanese indigenous Truku descent. Lean chiseled face with high sharp cheekbones, intense narrow deep-set eyes, thick straight eyebrows, prominent straight nose, thin firm lips, angular jaw, light stubble, deep brown skin.",
 'y4':"29 years old, of Taiwanese indigenous Bunun descent. Broad powerful round-square face, thick heavy brow, wide-set dark eyes, very wide nose, thick lips, massive jaw, short thick full beard, dark brown skin.",
 'y5':"24 years old, giant. Very long egg-shaped gentle-giant face, tiny close-set innocent round eyes, sparse rounded eyebrows, big long bulbous nose, big ears sticking out, long rounded chin, rosy light tan skin, clean-shaven.",
 'y6':"21 years old. Compact round-square face with a flat wide forehead, lively narrow smiling eyes, thick straight short eyebrows, small round nose, slightly gapped lively mouth kept closed, strong small chin, tan skin, clean-shaven.",
 'y7':"32 years old. Cheerful wide oval face with laugh lines, warm crinkled double-lid eyes, medium curved eyebrows, big rounded nose, wide smiling closed mouth, thick salt-free black mustache and soul patch, medium tan skin.",
 'y8':"27 years old. Weathered sea-worn diamond-shaped face, squinting but clearly open dark eyes, straight medium eyebrows with a gap at the end, strong hooked nose, thin lips, thin jawline beard, even golden brown tanned healthy skin.",
 'y9':"25 years old. Baby-faced big man with a very wide short face, large round puppy eyes, soft thick eyebrows, small flat nose, chubby cheeks, tiny chin, light brown skin, clean-shaven.",
 'y10':"34 years old. Blocky iron-like head, extremely wide neck, low flat forehead with horizontal wrinkles, small stern eyes, very bushy eyebrows, broken flat nose, long horseshoe mustache, dark tan skin with pockmarks.",
}
if __name__=='__main__':
    for n in sys.argv[1:] or P: create(n+'_hd','text-to-image','--ai-model','nano-banana-pro','--prompt',BASE.format(d=P[n]),'--aspect-ratio','3:4','--background','opaque')
