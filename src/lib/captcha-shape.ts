export const CAPTCHA_POINTS = 8;

type Random = (max: number) => number;

/** Радиусы «помятой» фигуры: один длинный выступ и неровные бока, поэтому поворот виден сразу. */
export function generateCaptchaRadii(random: Random): number[] {
  const radii = Array.from({ length: CAPTCHA_POINTS }, () => 34 + random(20));
  radii[0] = 100;
  radii[1] = 62 + random(12);
  return radii;
}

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

export function captchaPath(radii: number[]): string {
  const points = radii.map((radius, index) => {
    const angle = (index / radii.length) * Math.PI * 2 - Math.PI / 2;
    const length = (radius / 100) * 46;
    return { x: 50 + Math.cos(angle) * length, y: 50 + Math.sin(angle) * length };
  });
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last) return "";
  const fix = (value: number) => value.toFixed(1);
  let path = `M${fix((last.x + first.x) / 2)} ${fix((last.y + first.y) / 2)}`;
  points.forEach((point, index) => {
    const next = points[(index + 1) % points.length] ?? first;
    path += ` Q${fix(point.x)} ${fix(point.y)} ${fix((point.x + next.x) / 2)} ${fix((point.y + next.y) / 2)}`;
  });
  return `${path} Z`;
}
