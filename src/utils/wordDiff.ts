/*
 * 단어 단위 차이(#178 조건 19·20). 새 의존성 없이 최장 공통 부분열(LCS)로 계산한다.
 * - 단어 = 공백·줄바꿈으로 나눈 조각. 공백·줄바꿈만 바뀐 것은 차이로 보지 않는다.
 * - 연달아 바뀐 단어는 한 덩어리로 묶고, 같은 자리에서 바뀌면 삭제 덩어리 다음에 추가 덩어리를 둔다.
 * - 덩어리마다 앞 공백(lead)을 따로 두어, 줄바꿈을 지키면서 <del>·<ins> 안에는 단어만 넣을 수 있게 한다.
 */

export type DiffKind = 'same' | 'del' | 'ins';

export interface DiffPart {
    kind: DiffKind;
    /** 덩어리 앞 공백·줄바꿈(맨 앞 덩어리는 빈 글) */
    lead: string;
    /** 덩어리 글: 단어와 그 사이 공백·줄바꿈 */
    text: string;
}

interface Word {
    lead: string;
    word: string;
}

function words(text: string): Word[] {
    const out: Word[] = [];
    const re = /(\s*)(\S+)/g;
    for (let m = re.exec(text); m; m = re.exec(text)) {
        out.push({ lead: m[1], word: m[2] });
    }
    return out;
}

/** before → after 단어 차이 덩어리 목록 */
export function diffWords(before: string, after: string): DiffPart[] {
    const a = words(before);
    const b = words(after);
    const n = a.length;
    const m = b.length;
    // lcs[i][j] = a[i..]와 b[j..]의 최장 공통 부분열 길이
    const width = m + 1;
    const lcs = new Uint32Array((n + 1) * width);
    for (let i = n - 1; i >= 0; i -= 1) {
        for (let j = m - 1; j >= 0; j -= 1) {
            lcs[i * width + j] =
                a[i].word === b[j].word
                    ? lcs[(i + 1) * width + j + 1] + 1
                    : Math.max(lcs[(i + 1) * width + j], lcs[i * width + j + 1]);
        }
    }

    const ops: { kind: DiffKind; w: Word }[] = [];
    let i = 0;
    let j = 0;
    // 바뀐 구간(같은 단어 사이)마다 삭제를 모두 먼저, 추가를 그다음에 둔다.
    let dels: Word[] = [];
    let inss: Word[] = [];
    const flush = () => {
        for (const w of dels) ops.push({ kind: 'del', w });
        for (const w of inss) ops.push({ kind: 'ins', w });
        dels = [];
        inss = [];
    };
    while (i < n || j < m) {
        if (i < n && j < m && a[i].word === b[j].word) {
            flush();
            ops.push({ kind: 'same', w: b[j] });
            i += 1;
            j += 1;
        } else if (
            j >= m ||
            (i < n && lcs[(i + 1) * width + j] >= lcs[i * width + j + 1])
        ) {
            dels.push(a[i]);
            i += 1;
        } else {
            inss.push(b[j]);
            j += 1;
        }
    }
    flush();

    const parts: DiffPart[] = [];
    for (const op of ops) {
        const last = parts[parts.length - 1];
        if (last && last.kind === op.kind) {
            last.text += op.w.lead + op.w.word;
        } else {
            parts.push({
                kind: op.kind,
                lead: parts.length === 0 ? '' : op.w.lead,
                text: op.w.word,
            });
        }
    }
    return parts;
}

/** 단어 차이가 있는지(공백·줄바꿈만 바뀌었으면 false) */
export const hasWordChanges = (parts: DiffPart[]) =>
    parts.some((p) => p.kind !== 'same');
