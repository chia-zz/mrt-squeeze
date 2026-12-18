/** 難度怎麼套用到一站。前端開局與伺服器檢查分數共用，不能引用任何瀏覽器的東西 */

/** 套用難度後的開門秒數 */
export function doorSecondsFor(s: { doorSeconds: number }, m: { doorSecondsAdd: number }): number {
  return s.doorSeconds + m.doorSecondsAdd;
}

/** 套用難度後的月台人數：round(原人數 × 倍率)，最少 platformMin 人（原本 0 人的站維持 0） */
export function platformCountFor(s: { platform: number }, m: { platformMul: number; platformMin: number }): number {
  return s.platform <= 0 ? 0 : Math.max(m.platformMin, Math.round(s.platform * m.platformMul));
}
