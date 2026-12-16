export const CAPTCHA_POINTS = 8;

type Random = (max: number) => number;

export type CaptchaArrow = { bend: number; barb: number };

/** Стрелка с хвостом, изогнутым только в одну сторону: направление поворота видно сразу. */
export function generateCaptchaArrow(random: Random): CaptchaArrow {
  return { bend: 22 + random(24), barb: 8 + random(12) };
}

/** Алиас для совместимости с кодом, ожидающим radii */
export const generateCaptchaRadii = generateCaptchaArrow;

/** Четыре поворота одной фигуры с шагом 90°, в случайном порядке. */
export function generateCaptchaRotations(random: Random): number[] {
  const base = random(90);
  const rotations = [0, 90, 180, 270].map((step) => base + step);
  for (let index = rotations.length - 1; index > 0; index -= 1) {
    const other = random(index + 1);
    const current = rotations[index] ?? 0;
    rotations[index] = rotations[other] ?? 0;
    rotations[other] = current;
  }
  return rotations;
}

/** Контур стрелки вверх. Изгиб хвоста не зеркалится, поэтому фигура не похожа на круг или квадрат. */
export function captchaArrowPath(shape: CaptchaArrow): string {
  const bend = shape.bend;
  const barb = shape.barb;
  const n = (value: number) => value.toFixed(1);
  const tip = [50, 12];
  const rightHead = [72 + barb * 0.35, 38];
  const rightNeck = [58, 40];
  const tailOuter = [50 + bend * 0.55, 88];
  const tailInner = [50 + bend * 0.12, 74];
  const leftNeck = [40, 46];
  const leftHead = [26 - barb * 0.25, 38];
  const outerControl = [50 + bend, 58];
  const innerControl = [46 + bend * 0.15, 66];
  return [
    `M${n(tip[0] ?? 0)} ${n(tip[1] ?? 0)}`,
    `L${n(rightHead[0] ?? 0)} ${n(rightHead[1] ?? 0)}`,
    `L${n(rightNeck[0] ?? 0)} ${n(rightNeck[1] ?? 0)}`,
    `Q${n(outerControl[0] ?? 0)} ${n(outerControl[1] ?? 0)} ${n(tailOuter[0] ?? 0)} ${n(tailOuter[1] ?? 0)}`,
    `L${n(tailInner[0] ?? 0)} ${n(tailInner[1] ?? 0)}`,
    `Q${n(innerControl[0] ?? 0)} ${n(innerControl[1] ?? 0)} ${n(leftNeck[0] ?? 0)} ${n(leftNeck[1] ?? 0)}`,
    `L${n(leftHead[0] ?? 0)} ${n(leftHead[1] ?? 0)}`,
    "Z",
  ].join(" ");
}

/** Алиас для совместимости с AuthSheet */
export const captchaPath = (shape: any) => captchaArrowPath(shape as CaptchaArrow);

