"""Copy the game (../public) into the iPhone app.

Run after every change to the game:  python3 ios/tools/sync_web.py
"""
import pathlib
import re

ios = pathlib.Path(__file__).resolve().parent.parent
public, web = ios.parent / 'public', ios / 'GrabTwo/Web'

page = (public / 'index.html').read_text()


def swap(pattern, new):
    global page
    page, n = re.subn(pattern, lambda m: new, page)
    assert n == 1, f'found {n} times in index.html: {pattern}'


STYLE = '''<style>
@font-face{font-family:"Dela Gothic One";src:url("/DelaGothicOne.woff2")}
@font-face{font-family:Rubik;font-weight:300 900;src:url("/Rubik.woff2")}
'''
# an app should not select text on a long press, and has to keep clear of the notch and the home bar
FEEL = '''<style>
:root{--top:env(safe-area-inset-top,0px);--low:env(safe-area-inset-bottom,0px)}
*{-webkit-tap-highlight-color:transparent}
body{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
input,textarea,.said,#story{-webkit-user-select:text;user-select:text}
#app{padding-bottom:calc(32px + var(--low))}
#app:not(:has(>.hero,>.scene,>.splash,.bar)){padding-top:var(--top)}
#app>.hero{height:60vw;margin-top:var(--top);overflow:visible;clip-path:inset(-100px -100vw 0)}
#app>.scene{height:calc(clamp(120px,24vh,210px) + var(--top))}
.splash{padding-bottom:calc(32px + var(--low))}
.bar{padding-top:calc(10px + var(--top))}
.foot{padding-bottom:calc(14px + var(--low))}
#tap{top:calc(12px + var(--top))}
</style>
</head>'''
swap(r'<link rel="stylesheet" href="https://fonts\.googleapis[^>]*>\n<link rel="modulepreload"[^\n]*\n<style>\n', STYLE)
swap(r'</head>', FEEL)
swap(r'width=device-width,initial-scale=1', 'width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover')
assert 'https://' not in page, 'the page must not load anything from the network'

(web / 'index.html').write_text(page)
for name in ['app.js', 'rooms.js', 'music.js', 'draw.js', 'comic.js', 'safe.js', 'icon.svg']:
    (web / name).write_text((public / name).read_text())
print('synced')
