// 이슈 #170(3-2) 문제 유형·정답·자동 채점의 백엔드 요청·응답 모양(deeps-server#45).
// 가짜 백엔드(fake-servers.mjs)와 인수 테스트가 함께 쓴다. 백엔드 필드 이름·값이 바뀌면 이 파일만 고친다.
//
// 공개 규칙(#45, 팀장 전달 2026-12-09): 정답(correctChoiceIndexes·correctOx)과 결과는 공개 시점(마감 + 제출 여유 2초) 뒤에만 넣는다.
// 객관식 답변 content는 고른 보기 글을 번호 순으로 '\n'으로 이은 것, O/X는 'O'/'X'.
// 출제자 본인에게는 정답을 늘 넣는다. 채점 키워드 가이드(gradingGuide)는 출제자에게만 준다.
//
// 이슈 #173(3-3) 출제자 채점(deeps-server#48):
// - 채점 PUT /studies/:s/deeps/:q/answers/:answerId/grade { result: CORRECT|INCORRECT, answerUpdatedAt }
//   → 200 { answerId, result, gradedBy: 'AUTHOR', gradedAt }. 404(답변 없음)·403(출제자 아님·자기 답변)·400(객관식·O/X, 본문)·
//   409(answerUpdatedAt이 저장된 수정 시각과 다름). 같은 결과면 바꾸지 않고 지금 값. 채점 지우기 없음. 시각 제한 없음.
// - 주관식·코드 결과 = 저장된 result, 없으면 PENDING. 객관식·O/X는 3-2 그대로(계산, gradedBy AUTO).
// - 풀이자는 공개 전 결과 null. 출제자는 멤버 답변에서 주관식·코드 결과를 공개 전에도 받는다.
// - 멤버 답변 항목에 result·gradedBy(AUTO|AUTHOR|null)·gradedAt(출제자 채점일 때만)·updatedAt.
// - 주관식·코드 답변을 고치면 result·gradedBy를 지운다. gradedAt은 남긴다(#175, deeps-server#48 댓글: 채점된 적 있음 표시).
// - #175: 멤버 답변 항목에 regradeNeeded(boolean). 출제자 요청 + 주관식·코드 + 채점된 적 있음(gradedAt) + 지금 결과 없음이면 true,
//   그 밖에는 false. 다시 채점하면 false.

/** 필드 이름 */
export const F = {
    type: 'type',
    choices: 'choices',
    correctChoiceIndexes: 'correctChoiceIndexes',
    correctOx: 'correctOx',
    gradingGuide: 'gradingGuide',
    codeTemplate: 'codeTemplate',
    isMultipleAnswer: 'isMultipleAnswer',
    myAnswer: 'myAnswer',
    myResult: 'myResult',
    selectedChoiceIndexes: 'selectedChoiceIndexes',
    selectedOx: 'selectedOx',
    result: 'result',
    gradedBy: 'gradedBy',
    content: 'content',
    // #173
    gradedAt: 'gradedAt',
    updatedAt: 'updatedAt',
    answerUpdatedAt: 'answerUpdatedAt',
    // #175
    regradeNeeded: 'regradeNeeded',
};

/** 유형 값 */
export const TYPE = {
    MULTIPLE_CHOICE: 'MULTIPLE_CHOICE',
    OX: 'OX',
    SUBJECTIVE: 'SUBJECTIVE',
    CODE: 'CODE',
};

/** 결과 값 */
export const RESULT = { CORRECT: 'CORRECT', INCORRECT: 'INCORRECT', PENDING: 'PENDING' };
export const GRADED_AUTO = 'AUTO';
export const GRADED_AUTHOR = 'AUTHOR';
/** 채점 경로 꼴(가짜 서버 길 찾기·테스트 키) */
export const gradePath = (studyId, deepsId, answerId) => `/studies/${studyId}/deeps/${deepsId}/answers/${answerId}/grade`;
/** 채점 문구(백엔드 #48) */
export const GRADE_MESSAGES = {
    noAnswer: '존재하지 않는 답변입니다.',
    notCreator: '출제자만 채점할 수 있습니다.',
    ownAnswer: '자신의 답변은 채점할 수 없습니다.',
    autoType: '객관식·O/X 문제는 자동 채점됩니다.',
    conflict: '답변이 수정되었습니다. 다시 확인한 뒤 채점해 주세요.',
};

export const LIMITS = { choicesMin: 2, choicesMax: 5, choiceMax: 200, guideMax: 1000, templateMax: 10000 };

/** 출제·수정 본문에서 유형에 딸린 키 */
export const DEEPS_TYPE_KEYS = [F.type, F.choices, F.correctChoiceIndexes, F.correctOx, F.gradingGuide, F.codeTemplate];

/** 유형마다 보낼 수 있는 키(type 말고) */
const KEYS_OF = {
    [TYPE.MULTIPLE_CHOICE]: [F.choices, F.correctChoiceIndexes],
    [TYPE.OX]: [F.correctOx],
    [TYPE.SUBJECTIVE]: [F.gradingGuide],
    [TYPE.CODE]: [F.codeTemplate],
};

const has = (o, k) => o && Object.prototype.hasOwnProperty.call(o, k) && o[k] !== undefined && o[k] !== null;
const typeOf = (o) => (has(o, F.type) ? o[F.type] : TYPE.SUBJECTIVE);

/** 출제·수정 본문의 유형 필드 검사. 틀리면 메시지, 맞으면 null(#45 규칙) */
export function checkDeepsTypeBody(body) {
    const type = typeOf(body);
    if (!Object.values(TYPE).includes(type)) return `fake: type 값이 아닙니다: ${type}`;
    for (const key of DEEPS_TYPE_KEYS.slice(1)) {
        if (has(body, key) && !KEYS_OF[type].includes(key)) return `fake: ${key}은(는) ${type} 문제에 보낼 수 없습니다.`;
    }
    if (type === TYPE.MULTIPLE_CHOICE) {
        const choices = body[F.choices];
        if (!Array.isArray(choices) || choices.length < LIMITS.choicesMin || choices.length > LIMITS.choicesMax) {
            return 'fake: 보기는 2~5개여야 합니다.';
        }
        if (!choices.every((c) => typeof c === 'string' && c.trim().length >= 1 && c.trim().length <= LIMITS.choiceMax)) {
            return 'fake: 보기는 비어 있지 않은 200자 이하 글이어야 합니다.';
        }
        const correct = body[F.correctChoiceIndexes];
        if (!Array.isArray(correct) || correct.length < 1) return 'fake: 정답 보기를 하나 이상 지정해야 합니다.';
        if (new Set(correct).size !== correct.length) return 'fake: 정답 보기 번호가 중복됩니다.';
        if (!correct.every((i) => Number.isInteger(i) && i >= 0 && i < choices.length)) return 'fake: 정답 보기 번호가 범위를 벗어났습니다.';
    }
    if (type === TYPE.OX && typeof body[F.correctOx] !== 'boolean') return 'fake: O/X 정답이 필요합니다.';
    if (has(body, F.gradingGuide) && (typeof body[F.gradingGuide] !== 'string' || body[F.gradingGuide].length > LIMITS.guideMax)) {
        return 'fake: 채점 키워드 가이드는 1000자 이하여야 합니다.';
    }
    if (has(body, F.codeTemplate) && (typeof body[F.codeTemplate] !== 'string' || body[F.codeTemplate].length > LIMITS.templateMax)) {
        return 'fake: 기본 템플릿 코드는 10000자 이하여야 합니다.';
    }
    return null;
}

/** 저장할 유형 원본(가짜 상세 응답 원본에 넣는다) */
export function storedType(body) {
    const type = typeOf(body);
    return {
        [F.type]: type,
        [F.choices]: type === TYPE.MULTIPLE_CHOICE ? body[F.choices].map((c) => c.trim()) : [],
        [F.correctChoiceIndexes]: type === TYPE.MULTIPLE_CHOICE ? [...body[F.correctChoiceIndexes]] : [],
        [F.correctOx]: type === TYPE.OX ? body[F.correctOx] : null,
        [F.gradingGuide]: type === TYPE.SUBJECTIVE && has(body, F.gradingGuide) ? body[F.gradingGuide] : null,
        [F.codeTemplate]: type === TYPE.CODE && has(body, F.codeTemplate) ? body[F.codeTemplate] : null,
    };
}

/**
 * 테스트용: 문제 상세 원본에 넣을 유형 필드.
 * correct는 객관식 정답 번호(0부터), ox는 O/X 정답(true = O).
 * @param {{ type: string, choices?: string[], correct?: number[], ox?: boolean | null, guide?: string | null, template?: string | null }} input
 */
export function quizTypeRaw({ type, choices = [], correct = [], ox = null, guide = null, template = null }) {
    const body = { [F.type]: TYPE[type] ?? type };
    if (body[F.type] === TYPE.MULTIPLE_CHOICE) Object.assign(body, { [F.choices]: choices, [F.correctChoiceIndexes]: correct });
    if (body[F.type] === TYPE.OX) body[F.correctOx] = ox;
    if (body[F.type] === TYPE.SUBJECTIVE && guide !== null) body[F.gradingGuide] = guide;
    if (body[F.type] === TYPE.CODE && template !== null) body[F.codeTemplate] = template;
    return storedType(body);
}

/** 상세 원본에서 유형 원본을 꺼낸다(없으면 기존 문제 = 주관식) */
export function rawOf(detail) {
    return {
        [F.type]: has(detail, F.type) ? detail[F.type] : TYPE.SUBJECTIVE,
        [F.choices]: Array.isArray(detail?.[F.choices]) ? detail[F.choices] : [],
        [F.correctChoiceIndexes]: Array.isArray(detail?.[F.correctChoiceIndexes]) ? detail[F.correctChoiceIndexes] : [],
        [F.correctOx]: typeof detail?.[F.correctOx] === 'boolean' ? detail[F.correctOx] : null,
        [F.gradingGuide]: detail?.[F.gradingGuide] ?? null,
        [F.codeTemplate]: detail?.[F.codeTemplate] ?? null,
    };
}

/** 응답에서 유형·정답 원본 필드를 뺀다(공개 규칙을 적용하기 전, 또는 옛 백엔드 흉내) */
export function stripTypeFields(obj) {
    const out = { ...obj };
    for (const key of [...DEEPS_TYPE_KEYS, F.isMultipleAnswer, F.myAnswer, F.myResult]) delete out[key];
    return out;
}

/** 자동 채점: 객관식은 집합이 같을 때, O/X는 값이 같을 때 정답. 주관식·코드는 대기 */
export function grade(raw, answer) {
    if (raw[F.type] === TYPE.MULTIPLE_CHOICE) {
        const want = [...raw[F.correctChoiceIndexes]].sort().join(',');
        const got = [...(answer[F.selectedChoiceIndexes] ?? [])].sort().join(',');
        return want === got ? RESULT.CORRECT : RESULT.INCORRECT;
    }
    if (raw[F.type] === TYPE.OX) return answer[F.selectedOx] === raw[F.correctOx] ? RESULT.CORRECT : RESULT.INCORRECT;
    // #173: 주관식·코드는 출제자가 저장한 결과, 없으면 대기
    return answer[F.result] === RESULT.CORRECT || answer[F.result] === RESULT.INCORRECT ? answer[F.result] : RESULT.PENDING;
}

/** 답변의 수정 시각(없으면 제출 시각) */
export const answerUpdatedAt = (answer) => answer[F.updatedAt] ?? answer.createdAt;

const isAuto = (raw) => raw[F.type] === TYPE.MULTIPLE_CHOICE || raw[F.type] === TYPE.OX;

/** 문제 상세에 더하는 필드 */
export function detailFields(raw, { revealed, isCreator, mine }) {
    const showCorrect = revealed || isCreator;
    return {
        [F.type]: raw[F.type],
        [F.choices]: raw[F.choices],
        [F.codeTemplate]: raw[F.codeTemplate],
        [F.isMultipleAnswer]: raw[F.type] === TYPE.MULTIPLE_CHOICE && raw[F.correctChoiceIndexes].length >= 2,
        [F.correctChoiceIndexes]: showCorrect && raw[F.type] === TYPE.MULTIPLE_CHOICE ? raw[F.correctChoiceIndexes] : null,
        [F.correctOx]: showCorrect && raw[F.type] === TYPE.OX ? raw[F.correctOx] : null,
        [F.gradingGuide]: isCreator ? raw[F.gradingGuide] : null,
        [F.myAnswer]: mine
            ? { [F.selectedChoiceIndexes]: mine[F.selectedChoiceIndexes] ?? [], [F.selectedOx]: mine[F.selectedOx] ?? null }
            : null,
        [F.myResult]: revealed && mine ? grade(raw, mine) : null,
    };
}

/** 답변 본문 검사(#45). 틀리면 메시지, 맞으면 null */
export function checkAnswerBody(raw, body) {
    if (!body || typeof body !== 'object') return 'fake: 본문이 없습니다.';
    const keys = Object.keys(body).filter((k) => body[k] !== undefined);
    const type = raw[F.type];
    if (type === TYPE.MULTIPLE_CHOICE) {
        if (keys.length !== 1 || keys[0] !== F.selectedChoiceIndexes) return 'fake: 객관식은 selectedChoiceIndexes만 보냅니다.';
        const picked = body[F.selectedChoiceIndexes];
        if (!Array.isArray(picked) || picked.length < 1) return 'fake: 보기를 하나 이상 골라야 합니다.';
        if (new Set(picked).size !== picked.length) return 'fake: 같은 보기를 두 번 골랐습니다.';
        if (!picked.every((i) => Number.isInteger(i) && i >= 0 && i < raw[F.choices].length)) return 'fake: 보기 번호가 범위를 벗어났습니다.';
        if (raw[F.correctChoiceIndexes].length < 2 && picked.length !== 1) return 'fake: 정답이 하나인 문제는 보기 하나만 고릅니다.';
        return null;
    }
    if (type === TYPE.OX) {
        if (keys.length !== 1 || keys[0] !== F.selectedOx || typeof body[F.selectedOx] !== 'boolean') return 'fake: O/X는 selectedOx만 보냅니다.';
        return null;
    }
    if (keys.length !== 1 || keys[0] !== F.content) return 'fake: 주관식·코드는 content만 보냅니다.';
    const content = body[F.content];
    if (typeof content !== 'string' || content.length === 0) return 'fake: content가 없습니다.';
    if (content.length > 10000) return 'fake: content는 10000자 이하여야 합니다.';
    return null;
}

/** 저장할 답변 값(객관식·O/X의 content는 고른 보기 글, 결정 2) */
export function answerFromBody(raw, body) {
    const type = raw[F.type];
    if (type === TYPE.MULTIPLE_CHOICE) {
        const picked = [...body[F.selectedChoiceIndexes]];
        const ordered = [...picked].sort((a, b) => a - b);
        return { content: ordered.map((i) => raw[F.choices][i]).join('\n'), [F.selectedChoiceIndexes]: picked, [F.selectedOx]: null };
    }
    if (type === TYPE.OX) return { content: body[F.selectedOx] ? 'O' : 'X', [F.selectedChoiceIndexes]: [], [F.selectedOx]: body[F.selectedOx] };
    return { content: body[F.content], [F.selectedChoiceIndexes]: [], [F.selectedOx]: null };
}

/** GET answers/me에 더하는 필드 */
export function myAnswerFields(raw, answer, revealed) {
    return {
        [F.selectedChoiceIndexes]: answer[F.selectedChoiceIndexes] ?? [],
        [F.selectedOx]: answer[F.selectedOx] ?? null,
        [F.result]: revealed ? grade(raw, answer) : null,
    };
}

/** GET answers(멤버 답변) 항목마다 더하는 필드. 출제자는 주관식·코드 결과를 공개 전에도 받는다(#173). */
export function memberAnswerFields(raw, answer, revealed, isCreator = false) {
    const visible = revealed || (isCreator && !isAuto(raw));
    const authored = !isAuto(raw) && (answer[F.result] === RESULT.CORRECT || answer[F.result] === RESULT.INCORRECT);
    return {
        [F.selectedChoiceIndexes]: answer[F.selectedChoiceIndexes] ?? [],
        [F.selectedOx]: answer[F.selectedOx] ?? null,
        [F.result]: visible ? grade(raw, answer) : null,
        [F.gradedBy]: !visible ? null : isAuto(raw) ? GRADED_AUTO : authored ? GRADED_AUTHOR : null,
        [F.gradedAt]: visible && authored ? (answer[F.gradedAt] ?? null) : null,
        [F.updatedAt]: answerUpdatedAt(answer),
        [F.regradeNeeded]: isCreator && !isAuto(raw) && !authored && Boolean(answer[F.gradedAt]),
    };
}

/**
 * 채점 요청 처리(#48). 맞으면 { status: 200, body, next }(next는 바뀐 답변, 그대로면 같은 객체),
 * 틀리면 { status, message }.
 */
export function gradeAnswer(raw, answer, { isCreator, userId, body }) {
    if (!answer) return { status: 404, message: GRADE_MESSAGES.noAnswer };
    if (!isCreator) return { status: 403, message: GRADE_MESSAGES.notCreator };
    if (answer.authorId === userId) return { status: 403, message: GRADE_MESSAGES.ownAnswer };
    if (isAuto(raw)) return { status: 400, message: GRADE_MESSAGES.autoType };
    const result = body?.[F.result];
    const seen = body?.[F.answerUpdatedAt];
    if (result !== RESULT.CORRECT && result !== RESULT.INCORRECT) return { status: 400, message: 'fake: result가 CORRECT·INCORRECT가 아닙니다.' };
    if (typeof seen !== 'string' || Number.isNaN(Date.parse(seen))) return { status: 400, message: 'fake: answerUpdatedAt이 날짜가 아닙니다.' };
    if (Date.parse(seen) !== Date.parse(answerUpdatedAt(answer))) return { status: 409, message: GRADE_MESSAGES.conflict };
    const next = answer[F.result] === result ? answer : { ...answer, [F.result]: result, [F.gradedBy]: GRADED_AUTHOR, [F.gradedAt]: new Date().toISOString() };
    return {
        status: 200,
        next,
        body: { answerId: answer.answerId, [F.result]: next[F.result], [F.gradedBy]: GRADED_AUTHOR, [F.gradedAt]: next[F.gradedAt] },
    };
}

/** 답변 수정(PATCH me) 때: 주관식·코드면 채점을 지우고 수정 시각을 바꾼다 */
export function afterAnswerEdit(raw, answer) {
    const next = { ...answer, [F.updatedAt]: new Date().toISOString() };
    if (!isAuto(raw)) Object.assign(next, { [F.result]: null, [F.gradedBy]: null });
    return next;
}

/**
 * 문제 목록 항목에 더하는 필드(myResult는 공개 전·미제출·내가 낸 문제면 null)
 * @param {string} type
 * @param {string | null} [myResult]
 */
export function listItemFields(type, myResult = null) {
    return { [F.type]: TYPE[type] ?? type, [F.myResult]: myResult === null ? null : (RESULT[myResult] ?? myResult) };
}
