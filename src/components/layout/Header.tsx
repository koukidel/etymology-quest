"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Volume2, VolumeX } from "lucide-react";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { TabBar } from "./TabBar";
import { Seal } from "@/components/ui/Seal";
import { useTranslation } from "@/hooks/useTranslation";
import { useMounted } from "@/hooks/useMounted";
import { useGameStore, currentStreak } from "@/store/useGameStore";
import { isMuted, setMuted } from "@/lib/feedback";

export function Header() {
    const { t } = useTranslation();
    const pathname = usePathname();
    const { streak, lastActiveDate, graceUsedOn } = useGameStore();
    const mounted = useMounted();
    // localStorage-backed; synced after paint to stay SSR- and lint-safe.
    const [muted, setMutedState] = useState(false);
    useEffect(() => {
        const id = requestAnimationFrame(() => setMutedState(isMuted()));
        return () => cancelAnimationFrame(id);
    }, []);

    const activeStreak = mounted ? currentStreak(streak, lastActiveDate, graceUsedOn) : 0;
    const showMuted = mounted && muted;
    const toggleMute = () => {
        const next = !muted;
        setMuted(next);
        setMutedState(next);
    };

    // Funnel order: learn → apply → look up → reflect. Before Lesson 0 the
    // extra destinations stay hidden — one path, zero decisions (mirrors the
    // staged TabBar on mobile).
    const { hasSeenOnboarding } = useGameStore();
    const links = (mounted && hasSeenOnboarding ? [
        { href: "/", label: t('nav.path') },
        { href: "/practice", label: t('nav.practice') },
        { href: "/dictionary", label: t('nav.dictionary') },
        { href: "/profile", label: t('nav.progress') },
    ] : [
        { href: "/", label: t('nav.path') },
    ]);

    return (
        <header className="border-b border-border bg-background sticky top-0 z-40">
            <div className="max-w-3xl mx-auto px-6 h-16 flex items-center justify-between">
                <Link href="/" className="flex items-center gap-2 font-serif text-xl text-foreground" aria-label={t('app.title')}>
                    <Seal size={26} />
                    <span className="font-semibold tracking-tight">{t('app.title')}</span>
                </Link>

                <div className="flex items-center gap-6">
                    {/* Top nav on desktop only; mobile uses the bottom TabBar. */}
                    <nav className="hidden sm:flex items-center gap-5">
                        {links.map(link => (
                            <Link
                                key={link.href}
                                href={link.href}
                                className={`text-sm transition-colors ${
                                    pathname === link.href
                                        ? "text-foreground"
                                        : "text-muted-foreground hover:text-foreground"
                                }`}
                            >
                                {link.label}
                            </Link>
                        ))}
                    </nav>

                    {activeStreak > 0 && (
                        <span className="text-sm text-muted-foreground whitespace-nowrap" title={t('streak.label')}>
                            {`Day ${activeStreak}`}
                        </span>
                    )}

                    {/* Meta controls stay out of sight until the app is opened up —
                        every extra icon is a question a brand-new user has to ignore. */}
                    {mounted && hasSeenOnboarding && (
                        <button
                            onClick={toggleMute}
                            aria-label={showMuted ? t('sound.unmute') : t('sound.mute')}
                            className="text-muted-foreground hover:text-foreground transition-colors"
                        >
                            {showMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
                        </button>
                    )}

                    <LanguageSwitcher />
                </div>
            </div>
            <TabBar />
        </header>
    );
}
