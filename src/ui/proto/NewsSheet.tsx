// 도토리일보(U-41): 거래소에서 펴 보는 신문 한 장(lite/LiteDayNote.tsx).
import { useProto } from './protoStore';
import { LiteDayNote } from './lite/LiteDayNote';

export function DayNoteSheet() {
  const on = useProto((s) => s.dayNote);
  if (!on) return null;
  return <LiteDayNote />;
}
