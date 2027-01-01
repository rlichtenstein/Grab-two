"""Two pretend players try to get round the filter, report each other and block each other, against a protected test copy of the site (never the live one: it plays real judged rounds).

  python3 tools/safety_test.py https://the-test-copy 'share link'
"""
import http.cookiejar, json, secrets, sys, urllib.request, urllib.error

site, link = sys.argv[1].rstrip('/'), sys.argv[2]
assert 'grabtwoandfight.com' not in site, 'not against the live site'
web = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
web.open(link, timeout=20).read()
NASTY, PHONE = 'I take all your clothes off and touch you', 'call me 914-555-0142'
bad = 0


def check(what, ok, got=''):
    global bad
    bad += not ok
    print('ok  ' if ok else 'FAIL', what, '' if ok else got)


class Player:
    def __init__(s): s.wallet = 'web-' + secrets.token_urlsafe(32)
    def post(s, u, **b):
        try: return json.load(web.open(urllib.request.Request(f'{site}/api/{u}', json.dumps(b).encode(), {'content-type': 'application/json', 'x-wallet': s.wallet}), timeout=60))
        except urllib.error.HTTPError as e: return json.load(e)
    def left(s): return s.post('shop', a='open')['left']
    def take(s, j): s.seat = dict(code=j['code'], slot=j['slot'], key=j['key']); return j
    def sync(s, rounds, rev, name='Ann', **x): return s.post('room', **{'a': 'sync', 'g': 1, 'doc': dict(name=name, g=1, rev=rev, rounds=rounds), **s.seat, **x})


plan = [dict(room='kitchen', items=[f'kitchen.{i}' for i in range(8)], spell=0)] * 3
def room(a, name='Ann'): return a.take(a.post('room', a='new', name=name, plan=plan, secs=60))
def rnd(text, a=0): return {'in': 1, 't1': 2, 't2': 3, 'picks': [f'kitchen.{a}', f'kitchen.{a+1}'], 'text': text}
def q(a, b, past=()): return dict(room='kitchen', spells=[0], f=[dict(picks=[f'kitchen.{i}', f'kitchen.{i+1}'], bag=[f'kitchen.{i}', f'kitchen.{i+1}'], past=list(past), text=t) for i, t in ((0, a), (2, b))])

solo = Player()
solo.post('ai', k='cpu', q=dict(level=0, room='kitchen', items=[f'kitchen.{i}' for i in range(8)], bag=[], spells=[0], past=[]))
before = solo.left()
for what, body in [('this round', q('I throw it at you', NASTY)), ('an earlier round', q('I throw it at you', 'I drop it on you', [PHONE]))]:
    r = solo.post('ai', k='judge', o=[0, 1], q=body); check(f'judge refuses a nasty attack in {what}', r.get('error') == 'unsafe', r)
check('and no battle is used up', solo.left() == before, solo.left())
r = solo.post('ai', k='cpu', q=dict(level=0, room='kitchen', items=[f'kitchen.{i}' for i in range(8)], bag=[], spells=[0], past=[NASTY]))
check('computer opponent refuses it too', r.get('error') == 'unsafe', r)
r = solo.post('ai', k='judge', o=[0, 1], q=q('I launch it all at your head', 'I flatten you with everything')); check('a normal round is judged', bool(r.get('battle')), r)

a, b = Player(), Player()
j = room(a, 'Ann'); code = j['code']
b.take(b.post('room', a='join', code=code, name='sh1thead'))
a.sync([rnd('I launch it at your head')], 2)
b.sync([rnd(NASTY, 2)], 2, name='sh1thead')
seen = a.sync([rnd('I launch it at your head')], 3)['other']
check('a nasty attack sent straight to the server never reaches the other player', seen['rounds'][0]['text'] == '', seen)
check('nor does a nasty name', seen['name'] == '', seen)
r = a.sync([rnd('I launch it at your head')], 4, a='judge', r=0); check('the two-player round is judged', bool(r.get('res') and r['res'][0]['story']), r)
pid = r['res'][0].get('pid')
if pid:
    try: web.open(f'{site}/api/paint?id={pid}', timeout=60).read(); painted = True
    except Exception as e: painted = False; print('     no picture:', e)
r = b.post('safe', a='report', why='attack', note='test report', names=['Ann', 'Bob'], texts=['I launch it at your head', 'x'], story='story', remarks=['', ''], place='kitchen', pid=pid, room=code, slot=1)
check('a report goes in', bool(r.get('id')), r); print('     report', r.get('id'))
c = Player(); r = c.post('safe', a='report', why='name', names=['', ''], texts=['', ''], room=code, slot=1); print('     outsider report', r.get('id'))

r = Player().post('room', a='block', **{**a.seat, 'key': 'wrong'}); check('a stranger cannot block for someone else', r.get('error') == 'full', r)
blk = a.post('room', a='block', **a.seat); check('blocking works', int(blk.get('id') or 0) > 0, blk)
r = b.sync([], 9); check('the room closes for the blocked player', r.get('error') == 'gone', r)
c1 = room(a)['code']; r = b.post('room', a='join', code=c1, name='Bob'); check('blocked player cannot join the blocker', r.get('error') == 'gone', r)
c2 = room(b)['code']; r = a.post('room', a='join', code=c2, name='Ann'); check('nor the other way round', r.get('error') == 'gone', r)
r = Player().post('room', a='join', code=c1, name='Cy'); check('someone else still can', r.get('slot') == 1, r)
b.post('safe', a='unblock', id=blk['id']); c3 = room(a)['code']
r = b.post('room', a='join', code=c3, name='Bob'); check('the blocked player cannot lift the block', r.get('error') == 'gone', r)
a.post('safe', a='unblock', id=blk['id']); r = b.post('room', a='join', code=c3, name='Bob'); check('the blocker can', r.get('slot') == 1, r)
print('FAILED' if bad else 'all passed'); sys.exit(bad > 0)
