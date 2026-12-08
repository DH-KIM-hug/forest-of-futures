// 표시용 글꼴 Jua 는 여기서 한 번만 부른다(@fontsource 번들, woff2). 글자 체계: docs/gdd/LITE_TYPE.md
import '@fontsource/jua/korean-400.css';
import '@fontsource/jua/latin-400.css';
import { createRoot } from 'react-dom/client';
import App from './App';
import { startLoop } from './store/gameStore';
import { applyFastOverride } from './ui/proto/config';
import { bootProto } from './ui/proto/dev';

// 정산 간격 덮어쓰기(&fast=1)를 먼저 한 뒤 판을 차리고(저장이 있으면 이어 간다) 시계를 돌린다.
applyFastOverride();
bootProto();
void startLoop();
createRoot(document.getElementById('root')!).render(<App />);
