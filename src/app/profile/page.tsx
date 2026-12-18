"use client";

import Link from "next/link";
import { useGameStore, currentStreak, graceAvailable } from "@/store/useGameStore";
import { useTranslation } from "@/hooks/useTranslation";
import { useMounted } from "@/hooks/useMounted";
import { COURSES } from "@/data/courses";
import { allWords } from "@/data/words";
import { Header } from "@/components/layout/Header";
import { GrowthTree } from "@/components/progress/GrowthTree";
import { CountUp } from "@/components/ui/CountUp";
import { FirstVisitHint } from "@/components/ui/FirstVisitHint";
import { localDate } from "@/lib/date";
import { readConfusionLog } from "@/lib/confusionLog";

export default function ProfilePage() {
    const { masteredWords, masteryLog, streak, lastActiveDate, graceUsedOn, srs, missedParts, resetProgress } = useGameStore();
    const { t, language } = useTranslation();
    const mounted = useMounted();

    if (!mounted) return null;

    const coursesDone = COURSES.filter(c => c.lessons.every(l => masteredWords.includes(l.id))).length;
    const activeStreak = currentStreak(streak, lastActiveDate, graceUsedOn);
    const ja = language === 'ja';

    const wordLabel = (id: string) => allWords.find(w => w.id === id)?.word ?? id;

    const tiles = [
        { label: ja ? '学んだ単語' : 'Words learned', value: masteredWords.length, suffix: '' },
        { label: ja ? '連続学習日数' : 'Day streak', value: activeStreak, suffix: '' },
        { label: ja ? '修了コース' : 'Courses done', value: coursesDone, suffix: ` / ${COURSES.length}` },
    ];

    // Last 7 days as habit dots: filled = at least one word mastered that day.
    const activeDays = new Set(masteryLog.map(e => e.date).filter(Boolean));
    const week = Array.from({ length: 7 }, (_, i) => {
        const d = new Date();
        d.setDate(d.getDate() - (6 - i));
        return { iso: localDate(d), active: activeDays.has(localDate(d)) };
    });
    const weekIsos = new Set(week.map(w => w.iso));
    const weekWords = masteryLog.filter(e => e.date && weekIsos.has(e.date)).length;
    const weekChallenges = week.filter(w => localStorage.getItem(`minamoto_challenge_${w.iso}`) === '1').length;

    // Most recent masteries first; undated (migrated) entries sort last.
    const recent = [...masteryLog]
        .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))
        .slice(0, 8);

    // Weak parts: most-missed quiz parts (2+ misses), with a lesson to revisit.
    const weakParts = Object.entries(missedParts)
        .filter(([, n]) => n >= 2)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([partId, misses]) => {
            const carrier = allWords.find(w => w.blocks.some(b => b.id === partId));
            const block = carrier?.blocks.find(b => b.id === partId);
            return block && carrier ? { partId, misses, label: block.label.replace(/-/g, ''), lessonId: carrier.id } : null;
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

    return (
        <div className="min-h-screen">
            <Header />
            <main className="p-6 flex flex-col items-center">
                <header className="w-full max-w-xl mb-10 mt-6">
                    <h1 className="font-serif text-4xl text-foreground">Progress</h1>
                </header>

                <div className="w-full max-w-xl">
                    <FirstVisitHint id="profile" text={t('hint.profile')} />
                </div>

                <div className="w-full max-w-xl space-y-12">
                    {/* Growth tree */}
                    <GrowthTree />

                    {/* Stat tiles */}
                    <div className="grid grid-cols-3 gap-4">
                        {tiles.map(tile => (
                            <div key={tile.label} className="border border-border rounded-xl bg-card p-5">
                                <div className="font-serif text-3xl text-foreground tabular-nums">
                                    <CountUp value={tile.value} />{tile.suffix}
                                </div>
                                <div className="text-xs text-muted-foreground mt-1">{tile.label}</div>
                            </div>
                        ))}
                    </div>

                    {/* 7-day habit dots + weekly digest */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                            <span className="text-xs text-muted-foreground">{ja ? '直近7日' : 'Last 7 days'}</span>
                            <span className="flex items-center gap-2">
                                {week.map(d => (
                                    <span
                                        key={d.iso}
                                        title={d.iso}
                                        className={`inline-block w-2.5 h-2.5 rounded-full ${d.active ? 'bg-accent' : 'border border-border'}`}
                                    />
                                ))}
                            </span>
                        </div>
                        <span className="text-xs text-muted-foreground tabular-nums">
                            {ja
                                ? `今週：${weekWords}語 ・ お題${weekChallenges}回`
                                : `This week: ${weekWords} words · ${weekChallenges} challenges`}
                        </span>
                    </div>

                    {/* お休み札 — the streak's safety net, stated plainly */}
                    <p className="text-xs text-muted-foreground">
                        🛡 {t('progress.grace')}：{graceAvailable(graceUsedOn)
                            ? t('progress.grace_ready')
                            : t('progress.grace_used').replace('{date}', graceUsedOn ?? '')}
                    </p>

                    {/* Review forecast — SRS made visible (WaniKani-style trust) */}
                    <section>
                        <h2 className="text-xs uppercase tracking-[0.2em] text-muted-foreground mb-4">
                            {t('progress.forecast')}
                        </h2>
                        {Object.keys(srs).length === 0 ? (
                            <p className="text-xs text-muted-foreground">{t('progress.forecast_none')}</p>
                        ) : (() => {
                            const today = localDate();
                            const days = Array.from({ length: 7 }, (_, i) => {
                                const d = new Date();
                                d.setDate(d.getDate() + i);
                                const iso = localDate(d);
                                // Overdue reviews pile onto today.
                                const count = Object.values(srs).filter(e =>
                                    i === 0 ? e.due <= today : e.due === iso).length;
                                const label = i === 0 ? (ja ? '今日' : 'Today')
                                    : i === 1 ? (ja ? '明日' : 'Tmrw')
                                    : `${d.getMonth() + 1}/${d.getDate()}`;
                                return { iso, count, label };
                            });
                            const max = Math.max(1, ...days.map(d => d.count));
                            return (
                                <div className="flex items-end gap-2">
                                    {days.map(d => (
                                        <div key={d.iso} className="flex-1 flex flex-col items-center gap-1">
                                            <span className="text-xs tabular-nums text-muted-foreground">{d.count || ''}</span>
                                            <div
                                                className={`w-full rounded-t ${d.count > 0 ? 'bg-accent/70' : 'bg-muted'}`}
                                                style={{ height: `${6 + (d.count / max) * 42}px` }}
                                            />
                                            <span className="text-[10px] text-muted-foreground">{d.label}</span>
                                        </div>
                                    ))}
                                </div>
                            );
                        })()}
                    </section>

                    {/* Per-course progress */}
                    <section>
                        <h2 className="text-xs uppercase tracking-[0.2em] text-muted-foreground mb-4">
                            {ja ? 'コース' : 'Courses'}
                        </h2>
                        <div className="space-y-4">
                            {COURSES.map(course => {
                                const done = course.lessons.filter(l => masteredWords.includes(l.id)).length;
                                const total = course.lessons.length;
                                const pct = Math.round((done / total) * 100);
                                return (
                                    <div key={course.id}>
                                        <div className="flex items-baseline justify-between mb-1.5">
                                            <span className="font-serif text-lg text-foreground">
                                                {typeof course.title === 'string' ? course.title : course.title[language]}
                                            </span>
                                            <span className="text-sm text-muted-foreground">{done} / {total}</span>
                                        </div>
                                        <div className="h-1 rounded-full bg-muted overflow-hidden">
                                            <div className="h-full bg-accent transition-all" style={{ width: `${pct}%` }} />
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </section>

                    {/* Weak parts */}
                    {weakParts.length > 0 && (
                        <section>
                            <h2 className="text-xs uppercase tracking-[0.2em] text-muted-foreground mb-1.5">
                                {t('progress.weak_parts')}
                            </h2>
                            <p className="text-xs text-muted-foreground mb-4">
                                {t('progress.weak_parts.hint')}{' '}
                                <Link href="/practice/cloze" className="text-accent hover:opacity-80 underline underline-offset-4">
                                    {t('progress.weak_practice')}
                                </Link>
                            </p>
                            <div className="flex flex-wrap gap-2.5">
                                {weakParts.map(p => (
                                    <Link
                                        key={p.partId}
                                        href={`/lesson/${p.lessonId}`}
                                        className="inline-flex items-baseline gap-2 rounded-full border border-border px-4 py-1.5 hover:border-accent transition-colors"
                                    >
                                        <span className="font-serif text-lg text-foreground">{p.label}</span>
                                        <span className="text-xs text-error tabular-nums">×{p.misses}</span>
                                    </Link>
                                ))}
                            </div>
                        </section>
                    )}

                    {/* Recent history */}
                    {recent.length > 0 && (
                        <section>
                            <h2 className="text-xs uppercase tracking-[0.2em] text-muted-foreground mb-4">
                                {ja ? '最近学んだ言葉' : 'Recently learned'}
                            </h2>
                            <ul className="divide-y divide-border border-y border-border">
                                {recent.map(entry => (
                                    <li key={entry.id} className="flex items-baseline justify-between py-3">
                                        <span className="font-serif text-lg text-foreground">{wordLabel(entry.id)}</span>
                                        <span className="text-sm text-muted-foreground">
                                            {entry.date ?? (ja ? '以前' : 'earlier')}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    )}

                    {/* Backup: progress lives only in this browser's storage. */}
                    <div className="flex flex-wrap items-center gap-6">
                        <button
                            onClick={() => {
                                const data = {
                                    store: localStorage.getItem('etymology-quest-storage'),
                                    language: localStorage.getItem('etymology_language'),
                                    exportedAt: new Date().toISOString(),
                                };
                                const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
                                const a = document.createElement('a');
                                a.href = URL.createObjectURL(blob);
                                a.download = `zougo-progress-${localDate()}.json`;
                                a.click();
                                URL.revokeObjectURL(a.href);
                            }}
                            className="text-sm text-muted-foreground hover:text-accent transition-colors underline underline-offset-4"
                        >
                            {ja ? '進捗を書き出す' : 'Export progress'}
                        </button>
                        <label className="text-sm text-muted-foreground hover:text-accent transition-colors underline underline-offset-4 cursor-pointer">
                            {ja ? '進捗を読み込む' : 'Import progress'}
                            <input
                                type="file"
                                accept="application/json"
                                className="hidden"
                                onChange={async e => {
                                    const file = e.target.files?.[0];
                                    if (!file) return;
                                    try {
                                        const data = JSON.parse(await file.text());
                                        if (typeof data.store !== 'string') throw new Error('bad file');
                                        JSON.parse(data.store); // validate before committing
                                        localStorage.setItem('etymology-quest-storage', data.store);
                                        if (typeof data.language === 'string') localStorage.setItem('etymology_language', data.language);
                                        window.location.reload();
                                    } catch {
                                        alert(ja ? 'ファイルを読み込めませんでした。' : 'Could not read that file.');
                                    }
                                }}
                            />
                        </label>
                        <button
                            onClick={() => {
                                if (confirm(ja ? '本当にすべての進捗をリセットしますか？この操作は取り消せません。' : 'Reset all progress? This cannot be undone.')) {
                                    resetProgress();
                                    window.location.reload();
                                }
                            }}
                            className="text-sm text-muted-foreground hover:text-accent transition-colors underline underline-offset-4"
                        >
                            {ja ? '進捗をリセット' : 'Reset progress'}
                        </button>

                        {/* DEV ONLY — remove before sharing. Wipes everything including
                            the intake/tutorial/Lesson-0 flags so the whole first-run
                            funnel can be replayed from scratch. */}
                        <button
                            onClick={() => {
                                if (confirm(ja ? '【開発用】オンボーディングを含む全データを消去して最初からやり直しますか？' : '[DEV] Wipe everything (incl. onboarding) and start over?')) {
                                    localStorage.removeItem('etymology-quest-storage');
                                    for (const k of Object.keys(localStorage)) {
                                        if (k.startsWith('minamoto_')) localStorage.removeItem(k);
                                    }
                                    window.location.href = '/';
                                }
                            }}
                            className="text-sm text-muted-foreground/60 hover:text-accent transition-colors underline underline-offset-4"
                        >
                            {ja ? '完全リセット（開発用）' : 'Full reset (dev)'}
                        </button>

                        {/* DEV ONLY — 戸惑いログ: screens where a first-run user idled
                            10+ seconds. Local only; a compass for the next UX round. */}
                        {readConfusionLog().length > 0 && (
                            <details className="text-xs text-muted-foreground/60">
                                <summary className="cursor-pointer">
                                    {ja ? `戸惑いログ ${readConfusionLog().length}件（開発用）` : `Confusion log: ${readConfusionLog().length} (dev)`}
                                </summary>
                                <ul className="mt-2 space-y-0.5">
                                    {readConfusionLog().map((e, i) => (
                                        <li key={i}>{e.screen} ・ {e.at.slice(0, 16).replace('T', ' ')}</li>
                                    ))}
                                </ul>
                            </details>
                        )}
                    </div>
                </div>
            </main>
        </div>
    );
}
