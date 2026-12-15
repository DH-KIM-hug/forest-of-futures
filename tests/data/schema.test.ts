import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import * as D from '../../src/engine/data';

const dataDir = join(__dirname, '../../data');
const files = readdirSync(dataDir).filter((f) => f.endsWith('.json'));

describe('M0 데이터 스키마 (GDD_v2 4장)', () => {
  it('v1 파일과 본편 파일(U-75)은 없고 라이트가 읽는 파일이 모두 있다', () => {
    for (const f of ['balance', 'markets', 'lenders', 'events', 'talisman_lite', 'lite', 'endings_lite', 'traits_lite', 'deals_lite', 'leadroom_lite', 'stocks', 'stock_returns', 'coin_info'])
      expect(files).toContain(f + '.json');
    for (const f of ['jobs', 'loans', 'equipment', 'upgrades', 'legacy', 'friends', 'housing', 'tips', 'traits', 'heirlooms', 'endings'])
      expect(files).not.toContain(f + '.json');
  });

  it('모든 data/*.json 에 version: 2 가 있다', () => {
    for (const f of files) {
      const j = JSON.parse(readFileSync(join(dataDir, f), 'utf8'));
      expect(j.version, f).toBe(2);
    }
  });

  it('balance.json: 기본 판의 값, 본편 칸은 없다', () => {
    const b = D.balance;
    // U-29: 현금 0, 처음 코인 빚 30만은 전부 오소리 대부(물려받은 몫의 금리 상한 0.5%, U-47). 새 생은 lite.json start 가 덮는다(engine/lite.ts liteStartRun)
    expect(b.start).toMatchObject({ generation: 2, cash: 0, debts: { shark1: 300000 } });
    expect(b.start).not.toHaveProperty('house');
    expect(Object.keys(b.start.debts)).toEqual(['shark1']);
    expect(b.start.inheritedRateCap).toEqual({ shark1: 0.005 });
    // U-47: 정산 한 번 = 60초, 하루 = 정산 12번
    expect(b.settlement.intervalSec).toBe(60);
    expect(b.settlement).not.toHaveProperty('introSec');
    expect(b.settlement.dayCycleSettlements).toBe(12);
    expect(b.settlement.payOrder).toEqual(['shark2', 'shark1', 'capital', 'bank', 'upkeep']);
    expect(b.progression.futures.levCaps.map((c: any) => c.cap)).toEqual([50, 200]); // U-47: 계좌를 열면 50배, 확인서에 발도장을 찍으면 200배
    expect(b.trading.leverageOptions).toEqual([1, 2, 5, 10, 25, 50, 100, 200]);
    // 본편의 칸(U-75)과 폐지된 v2-draft 항목은 없다
    for (const k of ['living', 'mining', 'assets', 'seizure', 'inheritance', 'labor', 'ranking', 'economy', 'humanPattern', 'policyReserve', 'regularPerGen']) expect(b[k], k).toBeUndefined();
  });

  it('markets.json: 6종목(실제 시세 5개 + 날다람쥐코인), 실제 종목 이름이 없다(서버 설정에만)', () => {
    expect(D.marketDefs.map((m) => m.id)).toEqual(['DTC', 'BTH', 'MDT', 'SMS', 'JQQ', 'FLY']);
    // 날다람쥐코인(U-47): 실제 시장이 없는 숲 밈코인. 값은 시각의 함수라 난수 시세 설정이 없다
    expect(D.marketById.FLY).toMatchObject({ startPrice: 100, decimals: 2, tradable: true, synthetic: true });
    expect(D.marketById.DTC.startPrice).toBe(68000);
    expect(D.marketDefs.some((m) => 'minable' in m)).toBe(false); // 캐기(본편)가 없어 종목에 캐기 표시가 없다(U-75)
    const txt = readFileSync(join(dataDir, 'markets.json'), 'utf8');
    expect(txt).not.toMatch(/BTC|ETH|SOL|DOGE|XRP|Hyperliquid|BTCUSDT/);
    for (const m of D.marketDefs.filter((x) => !x.synthetic)) expect(D.simFeedCfg.params[m.id]).toBeTruthy();
  });

  it('lenders/events 의 개수와 핵심 값', () => {
    expect(D.lenderDefs.map((l) => [l.id, l.maxOverdue])).toEqual([['bank', 3], ['capital', 3], ['shark1', 2], ['shark2', 2]]);
    expect(D.lenderById.shark2.upfront).toBe(0.2); // 까마귀 선이자 20%(U-71). lite.json 의 upfront 와 같다
    // 금리는 lite.json rates 가 덮는다(selectors.ts lenderRate)
    expect(JSON.parse(readFileSync(join(dataDir, 'lite.json'), 'utf8')).rates).toEqual({ shark1: 0.008, capital: 0.015, shark2: 0.08 });
    expect(D.eventDefs.map((e) => e.id)).toEqual(['rate_hike', 'rate_cut']);
    expect(D.eventsMeta.rollProbPerSettlement).toBe(0.13);
  });
});
