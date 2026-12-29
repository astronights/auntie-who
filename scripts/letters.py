"""Makes the cut-down title fonts again, after words in the title files change.

Needs: pip install fonttools brotli. Run: python3 scripts/letters.py <folder to download fonts into>
Also writes tests/fonts/*.txt, which the tests compare with the title files.
"""
import json, pathlib, re, subprocess, sys, urllib.request
from fontTools.ttLib import TTFont

root = pathlib.Path(__file__).resolve().parent.parent
store = pathlib.Path(sys.argv[1])
GOOGLE = 'https://raw.githubusercontent.com/google/fonts/main/ofl/'
# Name, where it comes from, title files, the letters to keep, and the smallest options that work.
FONTS = [
    ('kai', GOOGLE + 'lxgwwenkaitc/LXGWWenKaiTC-Bold.ttf', ['zh', 'nan', 'yue'], '[\u2e80-\u9fff\u3000-\u303f\uff00-\uffef]', ['--layout-features=']),
    ('hangul', GOOGLE + 'gowunbatang/GowunBatang-Bold.ttf', ['ko'], '[\uac00-\ud7a3]', ['--layout-features=']),
    # Bengali letters join and change shape, so the whole alphabet and its joining rules stay.
    ('bengali', GOOGLE + 'notoserifbengali/NotoSerifBengali%5Bwdth%2Cwght%5D.ttf', ['bn', 'bnk'], None, ['--unicodes=U+0980-09FF,U+0964-0965,U+200C-200D,U+25CC', '--layout-features=*']),
]
store.mkdir(parents=True, exist_ok=True)
for name, url, files, pattern, options in FONTS:
    source = store / f'{name}.ttf'
    if not source.exists():
        urllib.request.urlretrieve(url, source)
    if name == 'bengali':
        cut = store / 'bengali-weights.ttf'
        subprocess.run(['fonttools', 'varLib.instancer', str(source), 'wdth=100', 'wght=400:700', '-o', str(cut)], check=True, capture_output=True)
        source = cut
    if pattern:
        words = ''.join((root / f'public/data/titles/{f}.json').read_text() for f in files)
        letters = ''.join(sorted(set(re.findall(pattern, words))))
        (root / f'tests/fonts/{name}.txt').write_text(letters)
        options = [f'--text={letters}', *options]
    out = root / f'public/fonts/{name}.woff2'
    subprocess.run(['pyftsubset', str(source), *options, '--flavor=woff2', f'--output-file={out}'], check=True)
    font = TTFont(out)
    if name == 'kai':
        # The licence keeps the original name for the full font.
        for record in font['name'].names:
            if record.nameID in (1, 3, 4, 6, 16):
                record.string = 'FamilyTitlesKai'
        font.save(out)
    if pattern:
        missing = [c for c in letters if ord(c) not in font.getBestCmap()]
        print('missing from', name, missing) if missing else None
    print(name, out.stat().st_size)
