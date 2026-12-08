// 정산 간격(U-47): 60초(&fast=1 이면 20초, ui/proto/config.ts). 정산 한 번에 오가는 돈은 간격과 무관하게 같다(정산당 숫자).
import { balance } from './data';
import type { RunState } from './types';

/** 이 생의 지금 정산 간격(초) */
export const settleSec = (_run: RunState): number => balance.settlement.intervalSec;

