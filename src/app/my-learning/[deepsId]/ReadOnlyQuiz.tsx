'use client';

import { useId } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import cn from 'classnames';
import { ArrowLeftIcon, Clock3Icon, LockIcon } from '@/components/icons';
import {
    StatusBadge,
    TypeTag,
    multiTagClass,
    secondaryButtonClass,
} from '@/components/studyParts';
import { TiptapViewer } from '@/components/TiptapViewer';
import { QuizEmptyState } from '@/app/study/[studyId]/create-quiz/components/DeepsForm';
import {
    ExpandableBox,
    SolutionBox,
    skeletonBlock,
} from '@/app/study/[studyId]/quiz/[quizId]/components/quizParts';
import {
    ChoiceResultList,
    CodeBox,
    OxResult,
    RegisteredAnswer,
    quizKindOf,
    type QuizKind,
} from '@/app/study/[studyId]/quiz/[quizId]/components/quizTypeParts';
import {
    AnswerBadge,
    Dot,
    kstShortDate,
    kstTime,
} from '@/app/study/components/answerCardParts';
import { cardClass } from '@/app/study/components/StudyQuizzes';
import {
    studyLabelOf,
    type LearningAnswer,
    type LearningDetail,
} from '../learningModel';
import { NARROW_WRAP, StudyStateLabel } from '../learningParts';

/*
 * #188(3-8) 나간 스터디 문제의 읽기 전용 화면(docs/stage3-8-design.md 6절).
 * 문제 Card(+ 해설·등록한 정답) → 내 답변 Card 한 단. 보기와 정답 표시는 지금 문제 화면처럼 답변·등록한 정답 쪽에 한 번만 그린다.
 * 힌트, 출제자 닉네임, 다른 멤버 답변, 댓글, 추천, 쓰기·고치기는 없다.
 */

function BackLink() {
    return (
        <Link
            href="/my-learning"
            className="-m-2 inline-flex items-center gap-1 rounded-md p-2 text-xs font-bold text-foreground-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-focus"
        >
            <ArrowLeftIcon className="size-4" />내 학습으로
        </Link>
    );
}

function MyAnswerContent({
    quiz,
    answer,
}: {
    quiz: QuizKind;
    answer: LearningAnswer;
}) {
    if (quiz.kind === 'choice') {
        return (
            <ChoiceResultList
                choices={quiz.choices}
                correct={quiz.correctChoices}
                picked={answer.selectedChoiceIndexes}
            />
        );
    }
    if (quiz.kind === 'ox') {
        return <OxResult correct={quiz.correctOx} picked={answer.selectedOx} />;
    }
    if (quiz.kind === 'code') {
        return <CodeBox code={answer.content} className="mt-5" />;
    }
    return (
        <ExpandableBox
            collapsedClassName="max-h-96"
            className="mt-5 text-sm leading-6 text-foreground-secondary"
        >
            <TiptapViewer html={answer.content} />
        </ExpandableBox>
    );
}

export function ReadOnlyQuiz({
    detail,
    serverNow,
}: {
    detail: LearningDetail;
    /** 날짜의 "올해"를 정할 서버 시각(하이드레이션 때 글이 달라지지 않게) */
    serverNow: number;
}) {
    const titleId = useId();
    const answerId = useId();
    // 유형이 없으면(옛 응답) 주관식(조건 19)
    const type = detail.type ?? 'SUBJECTIVE';
    const quiz = quizKindOf({ ...detail, type });
    const label = studyLabelOf(detail.isMember, detail.studyStatus);
    const createdDate = kstShortDate(detail.createdAt, serverNow);
    const expiredDate = kstShortDate(detail.expiredAt, serverNow);
    const answer = detail.creator ? null : detail.myAnswer;
    const submittedDate = kstShortDate(answer?.submittedAt ?? null, serverNow);

    return (
        <div className={NARROW_WRAP}>
            <BackLink />
            <p className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="min-w-0 text-sm font-bold break-words text-foreground-secondary">
                    {detail.studyTitle}
                </span>
                {label && (
                    <>
                        <span className="sr-only">, </span>
                        <StudyStateLabel label={label} />
                    </>
                )}
            </p>
            <p className="mt-3 flex items-start gap-2 rounded-xl bg-surface-muted px-3 py-2.5 text-xs leading-5 font-bold text-foreground-secondary">
                <LockIcon className="mt-0.5 size-3.5" />
                {detail.creator
                    ? '나간 스터디의 문제예요. 문제와 정답·해설만 볼 수 있어요.'
                    : '나간 스터디의 문제예요. 문제와 해설, 내 답변만 볼 수 있어요.'}
            </p>

            <div className="mt-5 space-y-5">
                <article
                    aria-labelledby={titleId}
                    className={cn(cardClass, 'min-w-0 p-6 md:p-8')}
                >
                    <div className="mb-4 flex flex-wrap items-center gap-2">
                        <TypeTag type={type} />
                        {quiz.kind === 'choice' && quiz.multiple && (
                            <span className={multiTagClass}>복수 정답</span>
                        )}
                        {detail.creator && (
                            <StatusBadge tone="success">내가 낸 문제</StatusBadge>
                        )}
                    </div>
                    <h1
                        id={titleId}
                        className="text-2xl leading-snug font-black break-words text-foreground-strong"
                    >
                        {detail.title}
                    </h1>
                    <p className="mt-2 flex flex-wrap gap-x-1 text-xs text-foreground-muted">
                        {createdDate && detail.createdAt && (
                            <span className="whitespace-nowrap">
                                <time dateTime={detail.createdAt}>{createdDate}</time> 출제
                            </span>
                        )}
                        {expiredDate && detail.expiredAt && (
                            <span className="whitespace-nowrap">
                                {createdDate && <Dot />}
                                <time dateTime={detail.expiredAt}>
                                    {`${expiredDate} ${kstTime(detail.expiredAt)}`}
                                </time>{' '}
                                마감
                            </span>
                        )}
                    </p>
                    <div className="mt-7 text-sm leading-7 text-foreground-secondary">
                        <TiptapViewer html={detail.description} />
                    </div>
                    <div className="mt-7 space-y-3 border-t border-surface-muted pt-6">
                        {detail.creator ? (
                            <>
                                <RegisteredAnswer
                                    quiz={quiz}
                                    guide={detail.gradingGuide}
                                />
                                <SolutionBox
                                    title="등록한 해설"
                                    html={detail.explanation ?? ''}
                                />
                            </>
                        ) : detail.explanation !== null ? (
                            <SolutionBox title="공식 해설" html={detail.explanation} />
                        ) : (
                            <p className="flex items-center gap-2 rounded-xl border border-dashed border-border p-4 text-sm font-bold text-foreground-muted">
                                <Clock3Icon className="size-4" />
                                마감 후 해설이 공개돼요.
                            </p>
                        )}
                    </div>
                </article>

                {answer && (
                    <section
                        aria-labelledby={answerId}
                        className={cn(cardClass, 'min-w-0 p-6 md:p-7')}
                    >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <h2
                                id={answerId}
                                className="text-xl font-black text-foreground-body"
                            >
                                내 답변
                            </h2>
                            <AnswerBadge
                                revealed={detail.revealed}
                                result={answer.result}
                            />
                        </div>
                        {(submittedDate || answer.lateSolved) && (
                            <p className="mt-2 flex flex-wrap gap-x-1 text-xs text-foreground-muted">
                                {submittedDate && answer.submittedAt && (
                                    <span className="whitespace-nowrap">
                                        <time dateTime={answer.submittedAt}>
                                            {submittedDate}
                                        </time>{' '}
                                        제출
                                    </span>
                                )}
                                {answer.lateSolved && (
                                    <span className="whitespace-nowrap">
                                        {submittedDate && <Dot />}
                                        마감 후 풀이
                                    </span>
                                )}
                            </p>
                        )}
                        <MyAnswerContent quiz={quiz} answer={answer} />
                    </section>
                )}
            </div>
        </div>
    );
}

/** 읽기 실패(401·404 밖): "내 학습으로"는 그대로, 다시 시도는 서버에서 다시 읽는다 */
export function ReadOnlyFailed() {
    const router = useRouter();
    return (
        <div className={NARROW_WRAP}>
            <BackLink />
            <div className="mt-5">
                <QuizEmptyState
                    message="문제를 불러오지 못했어요."
                    action={
                        <button
                            type="button"
                            onClick={() => router.refresh()}
                            className={secondaryButtonClass}
                        >
                            다시 시도
                        </button>
                    }
                />
            </div>
        </div>
    );
}

/** 서버 읽기가 늦을 때의 한 단 Skeleton */
export function ReadOnlySkeleton() {
    return (
        <div aria-busy="true" className={NARROW_WRAP}>
            <span className="sr-only">불러오는 중</span>
            <div className={cn(skeletonBlock, 'h-4 w-24')} />
            <div className={cn(skeletonBlock, 'mt-4 h-4 w-40')} />
            <div className={cn(skeletonBlock, 'mt-3 h-10 w-full rounded-xl')} />
            <div className={cn(cardClass, 'mt-5 p-6 md:p-8')}>
                <div className={cn(skeletonBlock, 'h-8 w-2/3')} />
                <div className={cn(skeletonBlock, 'mt-3 h-4 w-28')} />
                <div className="mt-5 space-y-3">
                    <div className={cn(skeletonBlock, 'h-4 w-full')} />
                    <div className={cn(skeletonBlock, 'h-4 w-5/6')} />
                    <div className={cn(skeletonBlock, 'h-24 w-full rounded-xl')} />
                </div>
            </div>
            <div className={cn(cardClass, 'mt-5 p-6 md:p-7')}>
                <div className={cn(skeletonBlock, 'h-6 w-28')} />
                <div className={cn(skeletonBlock, 'mt-5 h-24 w-full rounded-xl')} />
            </div>
        </div>
    );
}
