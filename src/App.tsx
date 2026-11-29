import { Game } from './ui/Game';
import DebugApp from './DebugApp';
import { ProtoApp } from './ui/proto/ProtoApp';
import { entry } from './ui/proto/config';

export default function App() {
  if (entry === 'debug') return <DebugApp />;
  return entry === 'proto' ? <ProtoApp /> : <Game />;
}
