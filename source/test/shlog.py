from play import *
async def main():
    async with G(port=8431, q='manual&fast&pr=1&botinput', size=(480, 300)) as g:
        print(await g.ev('()=>JSON.stringify(globalThis.__shlog)'))
INIT = 'globalThis.__shlog = [];'
import os; os.environ['INIT'] = INIT
asyncio.run(main())
