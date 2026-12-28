import type { Locator } from '@playwright/test';

/**
 * 이슈 #215(3-12f) 테마 4색 팔레트 띠 찾기 도우미.
 * 띠 = 같은 부모 아래에서 배경이 칠해진(불투명) 칸 4개가 같은 높이·같은 위쪽 선으로 왼→오 붙어 있는 것(칸 사이 0~4px).
 * 클래스·구조 이름은 보지 않고 그려진 위치·색만 본다. 없으면 null.
 */
export interface Band {
    /** 왼쪽 칸부터 계산된 배경색 */
    colors: string[];
    x: number;
    y: number;
    width: number;
    height: number;
    /** 띠 또는 조상이 aria-hidden="true" */
    hidden: boolean;
}

export const bandOf = (scope: Locator): Promise<Band | null> =>
    scope.first().evaluate((root) => {
        const opaque = (c: string) => {
            if (c === 'transparent') return false;
            const m = c.match(/^rgba\(([^)]+)\)$/);
            if (!m) return true;
            const a = Number(m[1].split(',').pop());
            return a > 0.5;
        };
        for (const parent of [root, ...Array.from(root.querySelectorAll('*'))]) {
            const cells = Array.from(parent.children)
                .map((el) => ({ el, r: el.getBoundingClientRect(), bg: getComputedStyle(el).backgroundColor }))
                .filter((c) => c.r.width > 0 && c.r.height > 0 && opaque(c.bg) && getComputedStyle(c.el).visibility === 'visible');
            if (cells.length !== 4) continue;
            cells.sort((a, b) => a.r.x - b.r.x);
            const h = cells[0].r.height;
            const top = cells[0].r.y;
            if (h < 4 || h > 40) continue;
            if (!cells.every((c) => Math.abs(c.r.height - h) <= 1 && Math.abs(c.r.y - top) <= 1)) continue;
            let adjacent = true;
            for (let i = 1; i < 4; i++) {
                const gap = cells[i].r.x - (cells[i - 1].r.x + cells[i - 1].r.width);
                if (gap < -1 || gap > 4) adjacent = false;
            }
            if (!adjacent) continue;
            const x = cells[0].r.x;
            const right = cells[3].r.x + cells[3].r.width;
            return { colors: cells.map((c) => c.bg), x, y: top, width: right - x, height: h, hidden: !!parent.closest('[aria-hidden="true"]') };
        }
        return null;
    });
