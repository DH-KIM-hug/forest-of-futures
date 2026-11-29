declare module '*?raw' {
  const content: string;
  export default content;
}
declare module '*.css';
declare module '*.png' {
  const src: string;
  export default src;
}
declare module '*.webp' {
  const src: string;
  export default src;
}
declare module '*phone_to_tail.gif?frames' {
  const frames: readonly string[];
  export default frames;
}
