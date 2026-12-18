"use client";

import { useState, useMemo, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { Word } from "@/data/types";
import { useTranslation } from "@/hooks/useTranslation";
import { sfx } from "@/lib/feedback";

interface Props {
    word: Word;
    onComplete?: () => void;
    /** If set, the hint blink runs automatically after this many ms of inactivity, repeating until cut. */
    autoHintMs?: number;
    /** Overrides the continue-button label on the completion view. */
    completeLabel?: string;
}

export function SlicerModule({ word, onComplete, autoHintMs, completeLabel }: Props) {
    const [foundCuts, setFoundCuts] = useState<number[]>([]);
    const [isComplete, setIsComplete] = useState(false);
    const [hintActive, setHintActive] = useState(false);
    const [wrongCut, setWrongCut] = useState<number | null>(null);
    const containerRef = useRef<HTMLDivElement | null>(null);
    const rowRef = useRef<HTMLDivElement | null>(null);
    const { t, language } = useTranslation();

    useEffect(() => {
        if (!autoHintMs || isComplete) return;
        const timer = setInterval(() => {
            setHintActive(true);
            setTimeout(() => setHintActive(false), 1400);
        }, autoHintMs);
        return () => clearInterval(timer);
    }, [autoHintMs, isComplete, foundCuts]);

    // Auto-fit long words (e.g. "Quarantine") inside the viewport width without wrapping.
    useEffect(() => {
        if (isComplete) return;
        const container = containerRef.current;
        const row = rowRef.current;
        if (!container || !row) return;

        const fit = () => {
            const available = container.clientWidth - 8;
            const natural = row.offsetWidth;
            const scale = natural > available && available > 0 ? Math.max(0.5, available / natural) : 1;
            row.style.transform = scale < 1 ? `scale(${scale})` : "";
        };

        const rafId = requestAnimationFrame(fit);
        const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(fit) : null;
        observer?.observe(container);
        window.addEventListener("resize", fit);

        return () => {
            cancelAnimationFrame(rafId);
            observer?.disconnect();
            window.removeEventListener("resize", fit);
        };
    }, [word.word, foundCuts.length, isComplete]);

    // Valid cut positions fall between blocks; labels spell the word.
    const cuts = useMemo(() => {
        let currentLen = 0;
        const validCuts: number[] = [];
        for (let i = 0; i < word.blocks.length - 1; i++) {
            currentLen += word.blocks[i].label.replace(/-/g, '').length;
            validCuts.push(currentLen);
        }
        return validCuts;
    }, [word]);

    const handleCut = (index: number) => {
        if (foundCuts.includes(index)) return;
        // Not a seam: flash the tapped gap red so the mistake is felt.
        if (!cuts.includes(index)) {
            sfx.wrong();
            setWrongCut(index);
            setTimeout(() => setWrongCut(null), 450);
            return;
        }

        sfx.snap();
        const newFound = [...foundCuts, index];
        setFoundCuts(newFound);
        if (newFound.length === cuts.length) {
            setIsComplete(true);
        }
    };

    const showHint = () => {
        setHintActive(true);
        setTimeout(() => setHintActive(false), 1200);
    };

    if (isComplete) {
        return (
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="text-center py-12 flex flex-col items-center"
            >
                <div className="flex flex-wrap items-stretch justify-center gap-3 mb-10">
                    {word.blocks.map((b, i) => {
                        const blockMeaning = typeof b.meaning === 'string' ? b.meaning : b.meaning[language];
                        return (
                            <div key={i} className="border border-border bg-card rounded-lg px-5 py-3 min-w-24">
                                <div className={`font-serif text-2xl ${b.type === 'root' ? 'text-accent' : 'text-foreground'}`}>
                                    {b.label.replace(/-/g, '')}
                                </div>
                                <div className="text-xs text-muted-foreground mt-1">{blockMeaning}</div>
                            </div>
                        );
                    })}
                </div>

                <button
                    onClick={() => onComplete && onComplete()}
                    className="w-full max-w-xs sm:w-auto px-10 py-3 bg-cta text-cta-foreground rounded-full hover:bg-cta-hover transition-colors"
                >
                    {completeLabel ?? t('lesson.slicer.continue')}
                </button>
            </motion.div>
        );
    }

    // The word must NEVER wrap: slicing across a line break contradicts the
    // whole exercise. Long words scale smoothly via clamp() plus JS ResizeObserver fallback.
    const len = word.word.length;
    const maxPx = len >= 15 ? 30 : len >= 12 ? 36 : len >= 10 ? 44 : len >= 8 ? 52 : 60;
    const minPx = len >= 13 ? 16 : 20;
    const vwFactor = Math.min(10, Number((72 / Math.max(len, 1)).toFixed(2)));
    const wordFontSize = `clamp(${minPx}px, ${vwFactor}vw, ${maxPx}px)`;

    return (
        <section className="text-center py-8">
            <div ref={containerRef} className="w-full overflow-hidden flex justify-center">
                <div
                    ref={rowRef}
                    style={{ fontSize: wordFontSize }}
                    className="inline-flex flex-nowrap items-center justify-center origin-center"
                >
                    <motion.div
                        animate={wrongCut !== null ? { x: [0, -5, 5, -3, 3, 0] } : {}}
                        transition={{ duration: 0.35 }}
                        className="flex flex-nowrap items-center justify-center select-none py-10"
                    >
                        {word.word.split('').map((char, i) => {
                            const cutIndex = i + 1;
                            const isLast = i === word.word.length - 1;
                            const isFound = foundCuts.includes(cutIndex);
                            const isHinted = hintActive && cuts.includes(cutIndex) && !isFound;

                            // A found cut pushes the two sides slightly apart — the
                            // word visibly "comes apart" instead of just gaining a line.
                            const cutBefore = foundCuts.includes(i); // cut right before this letter
                            return (
                                <div key={i} className="flex items-center">
                                    <motion.span
                                        animate={{ marginLeft: cutBefore ? 6 : 0 }}
                                        className="font-serif text-foreground tracking-[0.04em] leading-none"
                                    >
                                        {char}
                                    </motion.span>

                                    {!isLast && (
                                        <button
                                            onClick={() => handleCut(cutIndex)}
                                            aria-label={`Cut after letter ${i + 1}`}
                                            style={{ width: "0.56em", marginInline: "-0.12em", minWidth: "16px" }}
                                            className="h-16 cursor-pointer flex items-center justify-center group relative"
                                        >
                                            {isFound ? (
                                                <motion.div
                                                    initial={{ height: 0 }}
                                                    animate={{ height: '100%' }}
                                                    className="w-0.5 bg-cta"
                                                />
                                            ) : (
                                                <div className={`w-1.5 h-1.5 rounded-full transition-all ${
                                                    wrongCut === cutIndex
                                                        ? "bg-error scale-[2.2]"
                                                        : isHinted ? "bg-cta scale-150" : "bg-border group-hover:bg-cta/60"
                                                }`} />
                                            )}
                                        </button>
                                    )}
                                </div>
                            );
                        })}
                    </motion.div>
                </div>
            </div>

            <div className="flex items-center justify-center gap-6 mt-6">
                <p className="text-sm text-muted-foreground">{t('lesson.slicer.tap_gaps')}</p>
                <button
                    onClick={showHint}
                    className="text-sm text-cta hover:opacity-80 transition-opacity underline underline-offset-4"
                >
                    {t('lesson.slicer.hint')}
                </button>
            </div>
        </section>
    );
}
