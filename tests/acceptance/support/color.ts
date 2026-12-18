/**
 * 계산된 색 비교 도우미. polish.spec.ts(#158 8단계)에서 옮겼다(#168).
 * Chromium은 투명도·색 공간에 따라 rgb()·oklab()·color(srgb …)로 돌려주므로 표기와 관계없이 sRGB로 바꿔 비교한다.
 */

/** 계산된 색(rgb/rgba/oklab/color(srgb))을 sRGB 0~255와 알파로 바꾼다. */
export function toSrgb(value: string): [number, number, number, number] {
    const num = (t: string, scale = 1) => (t.endsWith('%') ? (parseFloat(t) / 100) * scale : parseFloat(t));
    const rgbM = value.match(/^rgba?\(([^)]*)\)$/);
    if (rgbM) {
        const p = rgbM[1].split(/[\s,/]+/).filter(Boolean);
        return [num(p[0]), num(p[1]), num(p[2]), p[3] === undefined ? 1 : num(p[3], 1)];
    }
    const encode = (c: number) => {
        const v = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
        return Math.max(0, Math.min(1, v)) * 255;
    };
    const srgbM = value.match(/^color\(srgb ([^)]*)\)$/);
    if (srgbM) {
        const [body, alpha] = srgbM[1].split('/');
        const p = body.trim().split(/\s+/).map((t) => num(t));
        return [p[0] * 255, p[1] * 255, p[2] * 255, alpha === undefined ? 1 : num(alpha.trim())];
    }
    const okM = value.match(/^oklab\(([^)]*)\)$/);
    if (okM) {
        const [body, alpha] = okM[1].split('/');
        const [Lt, at, bt] = body.trim().split(/\s+/);
        const L = num(Lt);
        const a = num(at, 0.4);
        const b = num(bt, 0.4);
        const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
        const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
        const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
        return [
            encode(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
            encode(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
            encode(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
            alpha === undefined ? 1 : num(alpha.trim()),
        ];
    }
    throw new Error(`읽을 수 없는 색: ${value}`);
}

/** 표기와 관계없이 같은 색인지(채널 ±1, 알파 ±0.01) */
export function sameColor(value: string, [r, g, b, a]: [number, number, number, number]) {
    const c = toSrgb(value);
    return Math.abs(c[0] - r) <= 1 && Math.abs(c[1] - g) <= 1 && Math.abs(c[2] - b) <= 1 && Math.abs(c[3] - a) <= 0.01;
}

/** '#RRGGBB' -> 불투명 sRGB */
export function hexColor(hex: string): [number, number, number, number] {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
}

/** WCAG 2.x 대비(알파는 무시하므로 불투명 색에만 쓴다) */
export function contrastRatio(a: string, b: string): number {
    const lum = (value: string) => {
        const [r, g, bl] = toSrgb(value).slice(0, 3).map((c) => {
            const s = c / 255;
            return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
    };
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
}
