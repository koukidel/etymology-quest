"use client";

import { Word } from "@/data/types";
import { motion } from "framer-motion";
import { useTranslation } from "@/hooks/useTranslation";

interface Props {
    word: Word;
    onNext: () => void;
}

export function PrimingView({ word, onNext }: Props) {
    const { t, language } = useTranslation();

    const history = typeof word.history === 'string' ? word.history : word.history[language];
    const meaning = typeof word.meaning === 'string' ? word.meaning : word.meaning[language];
    const tip = word.tip ? (typeof word.tip === 'string' ? word.tip : word.tip[language]) : null;
    // Example always shows the English sentence; the JA translation rides
    // below it in JA mode (the sentence itself is the point).
    const exampleEn = word.example ? (typeof word.example === 'string' ? word.example : word.example.en) : null;
    const exampleJa = word.example && typeof word.example !== 'string' ? word.example.ja : null;

    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="max-w-xl mx-auto text-center space-y-10 px-4"
        >
            <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
                {t('lesson.priming.origin_story')}
            </p>

            <h2 className="font-serif text-5xl sm:text-6xl text-foreground">
                {word.word}
            </h2>

            <p className="text-muted-foreground">{meaning}</p>

            <blockquote className="border-l-2 border-accent pl-6 text-left mx-auto max-w-md">
                <p className="font-serif italic text-lg text-foreground leading-relaxed">
                    {history}
                </p>
            </blockquote>

            {exampleEn && (
                <div className="text-left mx-auto max-w-md">
                    <p className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground mb-2">
                        {t('lesson.example_label')}
                    </p>
                    <p className="font-serif text-lg text-foreground leading-relaxed">{exampleEn}</p>
                    {language === 'ja' && exampleJa && (
                        <p className="text-sm text-muted-foreground mt-1">{exampleJa}</p>
                    )}
                </div>
            )}

            {tip && (
                <aside className="border-y border-border py-4 text-left mx-auto max-w-md">
                    <p className="text-[11px] uppercase tracking-[0.2em] text-accent mb-2">
                        {t('lesson.tip_label')}
                    </p>
                    <p className="text-sm text-muted-foreground leading-relaxed">
                        {tip}
                    </p>
                </aside>
            )}

            <button
                onClick={onNext}
                className="w-full max-w-xs sm:w-auto px-10 py-3 bg-cta text-cta-foreground rounded-full hover:bg-cta-hover transition-colors"            >
                {t('lesson.priming.i_understand')}
            </button>
        </motion.div>
    );
}
