type HeroLoopName = 'calm' | 'empty' | 'walk' | 'walk_empty' | 'walk_front' | 'walk_back' | 'cold_sweat' | 'liq_down' | 'gain_overhead' | 'loss_gasp';

export function HeroLoop({ name, art, x, y, width, height }: {
  name: HeroLoopName; art: string; x: number; y: number; width: number; height: number;
}) {
  return (
    <foreignObject x={x} y={y} width={width} height={height} data-art={art}>
      <picture>
        <source media="(prefers-reduced-motion: no-preference)" srcSet={new URL(`./img/v6/hero/gif/${name}.gif`, import.meta.url).href} />
        <img src={new URL(`./img/v6/hero/gif/${name}.png`, import.meta.url).href} alt="" style={{ display: 'block', width: '100%', height: '100%', objectFit: 'contain' }} />
      </picture>
    </foreignObject>
  );
}
