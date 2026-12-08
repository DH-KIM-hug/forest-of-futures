# 주식 탭(숲속 증권)의 등락율 표를 만든다: data/stock_returns.json
#
# 사용자 지시(2026-12-08): 「주식은 랜덤 등락율이 있으면 좋겠음(다른 실제 주식 몇십년치 레퍼런스 삼아서)」
# 하는 일: 성격이 다른 실제 주식 묶음마다, 수십 년치 하루 등락율(종가 ÷ 전날 종가 − 1)을 한데 모아
#          크기순으로 줄 세운 뒤 513개의 눈금(분위수)만 남긴다. 게임은 이 눈금 사이를 무작위로 뽑는다(src/engine/stocks.ts).
# 남기는 것: 눈금 숫자뿐이다. 날짜도, 값도, 차례도 남기지 않는다. 그래서 어느 날의 실제 흐름을 되짚을 수 없다.
# 넣는 것: 종목마다 raw_<티커>.json (야후 파이낸스 차트 응답과 같은 모양: chart.result[0].indicators.quote[0].close).
#          원본은 저장소에 넣지 않는다. 다른 출처로 바꾸려면 closes() 만 고치면 된다.
#
#   python3 scripts/stocks/build_returns.py <원본 폴더>
import json, os, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..'))
# 게임 종목의 성격 → 참고한 실제 주식(미국 상장, 1970~2026)
REF = {
    'utility':   ['DUK', 'SO', 'ED'],      # 숲속 전력공사: 전력 회사
    'reit':      ['O', 'NNN', 'FRT'],      # 도토리 리츠: 상가 리츠(다달이 배당)
    'staples':   ['KO', 'PG', 'CL'],       # 잣나무 소비재: 배당을 해마다 올린 생활 소비재
    'lender':    ['AXP', 'COF', 'WRLD'],   # 오소리 대부: 카드, 소액 대출
    'exchange':  ['CME', 'NDAQ', 'ICE'],   # FRX 숲거래소: 거래소
    'news':      ['NYT', 'LEE'],           # 도토리일보: 신문
    'biotech':   ['NVAX', 'SRPT', 'GERN'], # 날다람쥐 바이오: 작은 바이오
    'logistics': ['FDX', 'UPS', 'EXPD'],   # 까마귀 물류: 택배, 운송
}
N = 512          # 눈금 칸 수(눈금은 N + 1 개)
TAIL = 0.0002    # 양 끝 눈금: 0.02%, 99.98% (하루짜리 기록 실수 한두 개를 걸러 낸다)
UNIT = 0.0001    # 눈금 한 칸의 단위(0.01%)


def closes(path):
    j = json.load(open(path))['chart']['result'][0]
    return [x for x in j['indicators']['quote'][0]['close'] if x is not None and x > 0]


def returns(c):
    return [c[i] / c[i - 1] - 1 for i in range(1, len(c))]


def quantile(a, p):
    i = p * (len(a) - 1)
    lo = int(i)
    hi = min(len(a) - 1, lo + 1)
    return a[lo] + (a[hi] - a[lo]) * (i - lo)


def main(src):
    refs, report = {}, []
    for kind, tickers in REF.items():
        pool = []
        for t in tickers:
            pool += returns(closes(os.path.join(src, f'raw_{t}.json')))
        pool.sort()
        q = []
        for i in range(N + 1):
            p = min(1 - TAIL, max(TAIL, i / N))
            q.append(round(quantile(pool, p) / UNIT))
        refs[kind] = q
        mean = sum(pool) / len(pool)
        # 게임이 뽑는 값의 평균(눈금 사이를 곧게 이은 것)
        got = sum((q[i] + q[i + 1]) / 2 for i in range(N)) / N * UNIT
        sd = (sum((x - mean) ** 2 for x in pool) / len(pool)) ** 0.5
        report.append(f'{kind:9s} {len(pool):6d}일({len(pool) / 252:.0f}년) 평균 {mean * 100:+.3f}% 표준편차 {sd * 100:.2f}% 눈금 평균 {got * 100:+.3f}% 끝 {q[0] * UNIT * 100:+.1f}% {q[-1] * UNIT * 100:+.1f}%')
    out = {
        '_doc': '숲속 증권의 등락율 눈금(scripts/stocks/build_returns.py 가 만든다. 손으로 고치지 않는다). 성격마다 실제 주식 수십 년치 하루 등락율을 줄 세워 남긴 513개의 분위수. unit = 눈금 한 칸(0.01%). 날짜와 값은 없다.',
        'unit': UNIT,
        'refs': refs,
    }
    path = os.path.join(ROOT, 'data/stock_returns.json')
    with open(path, 'w', encoding='utf8') as f:
        f.write('{\n  "version": 2,\n')
        f.write(f'  "_doc": {json.dumps(out["_doc"], ensure_ascii=False)},\n')
        f.write(f'  "unit": {UNIT},\n  "refs": {{\n')
        f.write(',\n'.join(f'    "{k}": {json.dumps(v, separators=(",", ":"))}' for k, v in refs.items()))
        f.write('\n  }\n}\n')
    print('\n'.join(report))
    print('썼다:', os.path.relpath(path, ROOT), os.path.getsize(path), 'bytes')


if __name__ == '__main__':
    main(sys.argv[1])
