// 決定性的 PRNG：同一組輸入永遠算出同一張意見地圖，
// 也讓測試可以重現（Workers 的 Math.random 不可 seed）。
// 演算法與定律在 core/random。

import { codeUnits } from "../core/host";
import random from "../core/random.generated.mjs";

export function hashSeed(input: string): number {
  return random.hash(codeUnits(input));
}

export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    const draw = random.step(state);
    state = draw.state;
    return draw.value / 4294967296;
  };
}
