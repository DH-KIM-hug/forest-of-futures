# 두꺼비 점집 그림(U-89)을 웹용으로 만든다. 생성 아님: raw/ 의 원본을 오려 내고 줄여 webp 로 저장한다.
# 사용법: python3 mkweb_shop.py <원본 폴더> <저장소> [sprite-gen 경로]
# 부적 앞면 판(2줄 3칸: 재물, 액막이, 명줄 / 기사회생, 이자막이, 곳간)은 sprite-gen slice-sheet 로 자른 뒤 줄인다.
# 자른 중간 그림은 임시 폴더에 두고 지운다. 원본 옆에는 아무것도 쓰지 않는다.
import os, subprocess, sys, tempfile
from PIL import Image

raw = sys.argv[1].rstrip('/') + '/'
repo = sys.argv[2]
SPRITE_GEN = sys.argv[3] if len(sys.argv) > 3 else os.path.expanduser('~/.claude/skills/sprite-gen/.venv/bin/sprite-gen')
OUT = repo + '/src/ui/proto/img/v6/shop/'
os.makedirs(OUT, exist_ok=True)
FX = ['wealth', 'ward', 'life', 'comeback', 'interest', 'barn']
sizes = {}

def cut_img(im, name, h, q=88):
    """투명 배경 그림: 알파 테두리로 오려 내고 높이 h 로 줄인다"""
    im = im.convert('RGBA')
    bb = im.split()[-1].point(lambda v: 255 if v > 8 else 0).getbbox()
    im = im.crop(bb)
    im = im.resize((round(im.width * h / im.height), h), Image.LANCZOS)
    im.save(OUT + name + '.webp', 'WEBP', quality=q, method=6)
    sizes[name] = im.size

def cut(src, name, h, q=88):
    cut_img(Image.open(raw + src + '.png'), name, h, q)

def full(src, name, w, q=80):
    im = Image.open(raw + src + '.png').convert('RGB')
    im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    im.save(OUT + name + '.webp', 'WEBP', quality=q, method=6)
    sizes[name] = im.size

cut('b_toad', 'b_toad', 420)
cut('b_toad_happy', 'b_toad_happy', 420)
cut('b_toad_sigh', 'b_toad_sigh', 420)
full('shop_den', 'p_shop', 780)
cut('talisman_back', 't_back', 160)
with tempfile.TemporaryDirectory(prefix='mkweb_shop_') as tmp:
    subprocess.run([SPRITE_GEN, 'slice-sheet', '--sheet', raw + 'talisman_fronts.png', '--out-dir', tmp,
                    '--chroma-key', 'none', '--alpha-floor', '64', '--fit', 'contain', '--grid', '3x2',
                    '--names', ','.join(FX), '--prefix', 't_'], check=True, stdout=subprocess.DEVNULL)
    for fx in FX:
        cut_img(Image.open(f'{tmp}/t_{fx}.png'), 't_' + fx, 160)

tot = 0
for n, s in sizes.items():
    b = os.path.getsize(OUT + n + '.webp'); tot += b
    print(f"  {n}: {{ w: {s[0]}, h: {s[1]} }},  // {b // 1024}KB")
print('total KB', tot // 1024)
