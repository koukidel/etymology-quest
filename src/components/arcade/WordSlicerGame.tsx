"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { isMuted } from "@/lib/feedback";

const WORDS: ReadonlyArray<readonly [string, string]> = [
    ["CAT", "ねこ"],
    ["DOG", "いぬ"],
    ["SUN", "たいよう"],
    ["SKY", "そら"],
    ["SEA", "うみ"],
    ["RED", "あか"],
    ["RUN", "はしる"],
    ["EAT", "たべる"],
    ["BIG", "おおきい"],
    ["FUN", "たのしい"],
    ["STAR", "ほし"],
    ["MOON", "つき"],
    ["FISH", "さかな"],
    ["BIRD", "とり"],
    ["RAIN", "あめ"],
    ["SNOW", "ゆき"],
    ["TREE", "き"],
    ["BOOK", "ほん"],
    ["MILK", "ぎゅうにゅう"],
    ["RICE", "ごはん"],
    ["APPLE", "りんご"],
    ["WATER", "みず"],
    ["HAPPY", "しあわせ"],
    ["MUSIC", "おんがく"],
    ["SMILE", "えがお"],
    ["LIGHT", "ひかり"],
    ["NIGHT", "よる"],
    ["DREAM", "ゆめ"],
    ["HEART", "こころ"],
    ["CLOUD", "くも"],
    ["FLOWER", "はな"],
    ["FRIEND", "ともだち"],
    ["SUMMER", "なつ"],
    ["WINTER", "ふゆ"],
    ["ORANGE", "オレンジ"],
];

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const S_TITLE = 0;
const S_PLAY = 1;
const S_OVER = 2;

interface FlyingLetter {
    ch: string;
    needed: boolean;
    x: number;
    y: number;
    vx: number;
    vy: number;
    r: number;
    rot: number;
    vrot: number;
    hue: number;
}

interface SlicedPiece {
    ch: string;
    x: number;
    y: number;
    r: number;
    half: -1 | 1;
    vx: number;
    vy: number;
    rot: number;
    vrot: number;
    life: number;
    hue: number;
}

interface Particle {
    x: number;
    y: number;
    vx: number;
    vy: number;
    life: number;
    decay: number;
    size: number;
    hue: number;
}

interface FloatingText {
    x: number;
    y: number;
    text: string;
    color: string;
    life: number;
}

interface TrailPoint {
    x: number;
    y: number;
    life: number;
}

function segCircle(x1: number, y1: number, x2: number, y2: number, cx: number, cy: number, r: number): boolean {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len2 = dx * dx + dy * dy;
    let t = len2 ? ((cx - x1) * dx + (cy - y1) * dy) / len2 : 0;
    t = Math.max(0, Math.min(1, t));
    const px = x1 + t * dx;
    const py = y1 + t * dy;
    return Math.hypot(cx - px, cy - py) <= r;
}

/**
 * Full-screen HTML5 Canvas arcade game where players swipe flying letters in sequence to spell words.
 */
export function WordSlicerGame() {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        let W = 0;
        let H = 0;
        let DPR = 1;
        let animId = 0;
        let destroyed = false;
        const timeouts = new Set<number>();

        const scheduleTimeout = (fn: () => void, delayMs: number) => {
            const id = window.setTimeout(() => {
                timeouts.delete(id);
                if (!destroyed) fn();
            }, delayMs);
            timeouts.add(id);
            return id;
        };

        const clearAllTimeouts = () => {
            timeouts.forEach((id) => window.clearTimeout(id));
            timeouts.clear();
        };

        const resize = () => {
            DPR = Math.min(window.devicePixelRatio || 1, 2);
            W = window.innerWidth;
            H = window.innerHeight;
            canvas.width = W * DPR;
            canvas.height = H * DPR;
            ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        };

        const handleOrientationChange = () => {
            scheduleTimeout(resize, 100);
        };

        window.addEventListener("resize", resize);
        window.addEventListener("orientationchange", handleOrientationChange);
        resize();

        // ---- Audio (WebAudio, created on first touch) ----
        let audioCtx: AudioContext | null = null;
        const initAudio = () => {
            if (isMuted()) return;
            if (!audioCtx) {
                try {
                    const AudioCtor =
                        window.AudioContext ||
                        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
                    if (AudioCtor) {
                        audioCtx = new AudioCtor();
                    }
                } catch {
                    // Ignore audio context init failure on restricted browsers
                }
            }
            if (audioCtx && audioCtx.state === "suspended") {
                void audioCtx.resume();
            }
        };

        const beep = (freq: number, dur: number, type: OscillatorType = "sine", vol = 0.15) => {
            if (isMuted() || !audioCtx) return;
            const o = audioCtx.createOscillator();
            const g = audioCtx.createGain();
            o.type = type;
            o.frequency.value = freq;
            g.gain.setValueAtTime(vol, audioCtx.currentTime);
            g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
            o.connect(g).connect(audioCtx.destination);
            o.start();
            o.stop(audioCtx.currentTime + dur);
        };

        const sfx = {
            slice() {
                beep(880 + Math.random() * 220, 0.12, "triangle", 0.12);
            },
            wrong() {
                beep(160, 0.25, "sawtooth", 0.12);
            },
            complete() {
                beep(660, 0.1, "sine", 0.12);
                scheduleTimeout(() => beep(880, 0.1, "sine", 0.12), 100);
                scheduleTimeout(() => beep(1100, 0.2, "sine", 0.12), 200);
            },
            over() {
                beep(300, 0.3, "sawtooth", 0.1);
                scheduleTimeout(() => beep(200, 0.5, "sawtooth", 0.1), 250);
            },
        };

        // ---- Game state ----
        let state = S_TITLE;
        let score = 0;
        let best = 0;
        let lives = 3;
        let combo = 0;
        let wordsDone = 0;
        try {
            best = parseInt(localStorage.getItem("wordslicer_best") || "0", 10) || 0;
        } catch {
            best = 0;
        }

        let word = "";
        let meaning = "";
        let progress = 0;
        let letters: FlyingLetter[] = [];
        let pieces: SlicedPiece[] = [];
        let particles: Particle[] = [];
        let floats: FloatingText[] = [];
        const trail: TrailPoint[] = [];
        let shake = 0;
        let spawnTimer = 0;
        let lastTime = performance.now();
        let recentWords: string[] = [];

        const pickWord = () => {
            let candidates = WORDS.filter((w) => !recentWords.includes(w[0]));
            if (candidates.length === 0) {
                recentWords = [];
                candidates = [...WORDS];
            }
            const maxLen = wordsDone < 3 ? 4 : wordsDone < 7 ? 5 : 9;
            const fit = candidates.filter((w) => w[0].length <= maxLen);
            const pool = fit.length ? fit : candidates;
            const w = pool[Math.floor(Math.random() * pool.length)];
            recentWords.push(w[0]);
            if (recentWords.length > 8) recentWords.shift();
            word = w[0];
            meaning = w[1];
            progress = 0;
        };

        const letterRadius = () => Math.max(26, Math.min(W, H) * 0.055);

        const launchLetter = (ch: string, needed: boolean) => {
            const r = letterRadius();
            const x = W * (0.15 + Math.random() * 0.7);
            const targetX = W * (0.2 + Math.random() * 0.6);
            letters.push({
                ch,
                needed,
                x,
                y: H + r,
                vx: (targetX - x) / 1400,
                vy: -(0.0015 * H + Math.random() * 0.0002 * H),
                r,
                rot: Math.random() * Math.PI * 2,
                vrot: (Math.random() - 0.5) * 0.004,
                hue: needed ? 45 : 200 + Math.random() * 100,
            });
        };

        const spawnWave = () => {
            const remaining = word.slice(progress).split("");
            const need = remaining.slice(0, Math.min(3, remaining.length));
            const decoyCount = Math.min(1 + Math.floor(wordsDone / 3), 3);
            const decoys: string[] = [];
            for (let i = 0; i < decoyCount; i++) {
                let ch = "";
                do {
                    ch = ALPHABET[Math.floor(Math.random() * 26)];
                } while (word.includes(ch));
                decoys.push(ch);
            }
            const all: Array<[string, boolean]> = [
                ...need.map((c): [string, boolean] => [c, true]),
                ...decoys.map((c): [string, boolean] => [c, false]),
            ];
            for (let i = all.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [all[i], all[j]] = [all[j], all[i]];
            }
            all.forEach(([ch, needed], i) => {
                scheduleTimeout(() => {
                    if (state === S_PLAY) launchLetter(ch, needed);
                }, i * 220);
            });
            spawnTimer = 3400 + all.length * 220;
        };

        const startGame = () => {
            clearAllTimeouts();
            score = 0;
            lives = 3;
            combo = 0;
            wordsDone = 0;
            letters = [];
            pieces = [];
            particles = [];
            floats = [];
            recentWords = [];
            pickWord();
            spawnTimer = 600;
            state = S_PLAY;
        };

        const gameOver = () => {
            state = S_OVER;
            sfx.over();
            if (score > best) {
                best = score;
                try {
                    localStorage.setItem("wordslicer_best", String(best));
                } catch {
                    // Ignore storage quota / privacy mode errors
                }
            }
        };

        // ---- Effects ----
        const burst = (x: number, y: number, hue: number, n: number) => {
            for (let i = 0; i < n; i++) {
                const a = Math.random() * Math.PI * 2;
                const sp = 0.05 + Math.random() * 0.35;
                particles.push({
                    x,
                    y,
                    vx: Math.cos(a) * sp,
                    vy: Math.sin(a) * sp - 0.1,
                    life: 1,
                    decay: 0.0015 + Math.random() * 0.002,
                    size: 2 + Math.random() * 4,
                    hue,
                });
            }
        };

        const addFloat = (x: number, y: number, text: string, color: string) => {
            floats.push({ x, y, text, color, life: 1 });
        };

        const sliceLetter = (L: FlyingLetter, idx: number) => {
            letters.splice(idx, 1);
            if (L.needed && L.ch === word[progress]) {
                progress++;
                combo++;
                const pts = 10 * Math.min(combo, 10);
                score += pts;
                sfx.slice();
                burst(L.x, L.y, 50, 18);
                addFloat(L.x, L.y - 30, "+" + pts + (combo > 1 ? " x" + combo : ""), "#ffd54a");

                for (const dir of [-1, 1] as const) {
                    pieces.push({
                        ch: L.ch,
                        x: L.x,
                        y: L.y,
                        r: L.r,
                        half: dir,
                        vx: dir * (0.08 + Math.random() * 0.08),
                        vy: -0.15 - Math.random() * 0.1,
                        rot: L.rot,
                        vrot: dir * 0.006,
                        life: 1,
                        hue: L.hue,
                    });
                }

                if (progress >= word.length) {
                    const bonus = 50 + word.length * 10;
                    score += bonus;
                    wordsDone++;
                    sfx.complete();
                    addFloat(W / 2, H * 0.3, word + " かんせい！ +" + bonus, "#7cf9a5");
                    burst(W / 2, H * 0.3, 130, 30);
                    letters = [];
                    pickWord();
                    spawnTimer = 1200;
                }
            } else {
                combo = 0;
                lives--;
                shake = 12;
                sfx.wrong();
                burst(L.x, L.y, 0, 14);
                addFloat(L.x, L.y - 30, "ミス！", "#ff6b6b");
                if (lives <= 0) gameOver();
            }
        };

        // ---- Input ----
        let pointerDown = false;
        let lastPX = 0;
        let lastPY = 0;

        const pointerPos = (e: TouchEvent | MouseEvent): [number, number] => {
            if ("touches" in e && e.touches.length) {
                return [e.touches[0].clientX, e.touches[0].clientY];
            }
            const me = e as MouseEvent;
            return [me.clientX, me.clientY];
        };

        const onDown = (e: TouchEvent | MouseEvent) => {
            e.preventDefault();
            initAudio();
            const [x, y] = pointerPos(e);
            if (state === S_TITLE || state === S_OVER) {
                startGame();
                return;
            }
            pointerDown = true;
            lastPX = x;
            lastPY = y;
            trail.push({ x, y, life: 1 });
        };

        const onMove = (e: TouchEvent | MouseEvent) => {
            e.preventDefault();
            if (!pointerDown || state !== S_PLAY) return;
            const [x, y] = pointerPos(e);
            trail.push({ x, y, life: 1 });
            if (trail.length > 24) trail.shift();

            const dx = x - lastPX;
            const dy = y - lastPY;
            const distMoved = Math.hypot(dx, dy);
            if (distMoved > 4) {
                for (let i = letters.length - 1; i >= 0; i--) {
                    const L = letters[i];
                    if (segCircle(lastPX, lastPY, x, y, L.x, L.y, L.r)) {
                        sliceLetter(L, i);
                    }
                }
            }
            lastPX = x;
            lastPY = y;
        };

        const onUp = (e: TouchEvent | MouseEvent) => {
            e.preventDefault();
            pointerDown = false;
        };

        canvas.addEventListener("touchstart", onDown, { passive: false });
        canvas.addEventListener("touchmove", onMove, { passive: false });
        canvas.addEventListener("touchend", onUp, { passive: false });
        canvas.addEventListener("mousedown", onDown);
        canvas.addEventListener("mousemove", onMove);
        canvas.addEventListener("mouseup", onUp);

        // ---- Update & draw ----
        const update = (dt: number) => {
            if (state === S_PLAY) {
                spawnTimer -= dt;
                if (spawnTimer <= 0) spawnWave();

                const g = 0.0022 * (H / 700);
                for (let i = letters.length - 1; i >= 0; i--) {
                    const L = letters[i];
                    L.vy += g * dt * 0.45;
                    L.x += L.vx * dt;
                    L.y += L.vy * dt;
                    L.rot += L.vrot * dt;
                    if (L.y > H + L.r * 2 && L.vy > 0) {
                        letters.splice(i, 1);
                        if (L.needed && L.ch === word[progress]) combo = 0;
                    }
                }
                for (let i = pieces.length - 1; i >= 0; i--) {
                    const p = pieces[i];
                    p.vy += g * dt * 0.5;
                    p.x += p.vx * dt;
                    p.y += p.vy * dt;
                    p.rot += p.vrot * dt;
                    p.life -= 0.0012 * dt;
                    if (p.life <= 0 || p.y > H + 100) pieces.splice(i, 1);
                }
            }

            for (let i = particles.length - 1; i >= 0; i--) {
                const p = particles[i];
                p.vy += 0.0008 * dt;
                p.x += p.vx * dt;
                p.y += p.vy * dt;
                p.life -= p.decay * dt;
                if (p.life <= 0) particles.splice(i, 1);
            }
            for (let i = floats.length - 1; i >= 0; i--) {
                floats[i].y -= 0.04 * dt;
                floats[i].life -= 0.0011 * dt;
                if (floats[i].life <= 0) floats.splice(i, 1);
            }
            for (let i = trail.length - 1; i >= 0; i--) {
                trail[i].life -= 0.005 * dt;
                if (trail[i].life <= 0) trail.splice(i, 1);
            }
            if (shake > 0) shake = Math.max(0, shake - 0.03 * dt);
        };

        const drawBg = () => {
            const grd = ctx.createLinearGradient(0, 0, 0, H);
            grd.addColorStop(0, "#16213e");
            grd.addColorStop(1, "#1a1a2e");
            ctx.fillStyle = grd;
            ctx.fillRect(0, 0, W, H);
        };

        const drawLetterBubble = (
            x: number,
            y: number,
            r: number,
            rot: number,
            ch: string,
            hue: number,
            needed: boolean,
            alpha: number,
            half: -1 | 0 | 1
        ) => {
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(rot);
            ctx.globalAlpha = alpha;
            if (half !== 0) {
                ctx.beginPath();
                ctx.arc(
                    0,
                    0,
                    r,
                    half === -1 ? Math.PI / 2 : -Math.PI / 2,
                    half === -1 ? (3 * Math.PI) / 2 : Math.PI / 2
                );
                ctx.closePath();
                ctx.clip();
            }
            ctx.beginPath();
            ctx.arc(0, 0, r, 0, Math.PI * 2);
            ctx.fillStyle = `hsla(${hue}, 70%, ${needed ? 60 : 45}%, 0.95)`;
            ctx.fill();
            ctx.lineWidth = 3;
            ctx.strokeStyle = "rgba(255,255,255,0.7)";
            ctx.stroke();
            ctx.fillStyle = "#fff";
            ctx.font = `bold ${r * 1.1}px -apple-system, "Segoe UI", sans-serif`;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(ch, 0, r * 0.05);
            ctx.restore();
        };

        const draw = () => {
            ctx.save();
            if (shake > 0) {
                ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
            }
            drawBg();

            const fs = Math.min(W, H);

            if (state === S_TITLE) {
                ctx.textAlign = "center";
                ctx.fillStyle = "#ffd54a";
                ctx.font = `bold ${fs * 0.11}px -apple-system, "Segoe UI", sans-serif`;
                ctx.fillText("Word Slicer", W / 2, H * 0.3);
                ctx.fillStyle = "#fff";
                ctx.font = `${fs * 0.042}px -apple-system, "Segoe UI", sans-serif`;
                ctx.fillText("とんでくるアルファベットをスワイプで切って", W / 2, H * 0.44);
                ctx.fillText("たんごを かんせいさせよう！", W / 2, H * 0.44 + fs * 0.06);
                ctx.fillStyle = "#7cf9a5";
                ctx.font = `bold ${fs * 0.05}px -apple-system, "Segoe UI", sans-serif`;
                const blink = Math.sin(performance.now() / 300) > -0.3;
                if (blink) ctx.fillText("タップしてスタート", W / 2, H * 0.65);
                if (best > 0) {
                    ctx.fillStyle = "rgba(255,255,255,0.6)";
                    ctx.font = `${fs * 0.035}px sans-serif`;
                    ctx.fillText("ベストスコア: " + best, W / 2, H * 0.75);
                }
                ctx.restore();
                return;
            }

            for (const p of pieces) {
                drawLetterBubble(p.x, p.y, p.r, p.rot, p.ch, p.hue, false, Math.max(0, p.life), p.half);
            }
            for (const L of letters) {
                drawLetterBubble(L.x, L.y, L.r, L.rot, L.ch, L.hue, L.needed, 1, 0);
            }
            for (const p of particles) {
                ctx.globalAlpha = Math.max(0, p.life);
                ctx.fillStyle = `hsl(${p.hue}, 90%, 65%)`;
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.globalAlpha = 1;

            if (trail.length > 1) {
                ctx.lineCap = "round";
                ctx.lineJoin = "round";
                for (let i = 1; i < trail.length; i++) {
                    const a = trail[i - 1];
                    const b = trail[i];
                    ctx.strokeStyle = `rgba(140, 220, 255, ${b.life * 0.9})`;
                    ctx.lineWidth = 6 * b.life + 1;
                    ctx.beginPath();
                    ctx.moveTo(a.x, a.y);
                    ctx.lineTo(b.x, b.y);
                    ctx.stroke();
                }
            }

            for (const f of floats) {
                ctx.globalAlpha = Math.max(0, f.life);
                ctx.fillStyle = f.color;
                ctx.font = `bold ${fs * 0.045}px -apple-system, "Segoe UI", sans-serif`;
                ctx.textAlign = "center";
                ctx.fillText(f.text, f.x, f.y);
            }
            ctx.globalAlpha = 1;

            // ---- HUD ----
            const topPad = Math.max(H * 0.02, 14);
            const safeTop = topPad + fs * 0.02;

            ctx.textAlign = "left";
            ctx.fillStyle = "#fff";
            ctx.font = `bold ${fs * 0.045}px sans-serif`;
            ctx.fillText("スコア " + score, 64, safeTop + fs * 0.04);

            ctx.textAlign = "right";
            let hearts = "";
            for (let i = 0; i < 3; i++) hearts += i < lives ? "❤️" : "🖤";
            ctx.font = `${fs * 0.045}px sans-serif`;
            ctx.fillText(hearts, W - 16, safeTop + fs * 0.04);

            ctx.textAlign = "center";
            const wy = safeTop + fs * 0.13;
            const letterW = fs * 0.075;
            const totalW = word.length * letterW;
            ctx.font = `bold ${fs * 0.07}px "Courier New", monospace`;
            for (let i = 0; i < word.length; i++) {
                const x = W / 2 - totalW / 2 + i * letterW + letterW / 2;
                ctx.fillStyle = i < progress ? "#7cf9a5" : "rgba(255,255,255,0.35)";
                ctx.fillText(i < progress ? word[i] : i === progress ? word[i] : "?", x, wy);
                if (i === progress) {
                    ctx.fillStyle = "#ffd54a";
                    ctx.fillRect(x - letterW * 0.35, wy + fs * 0.015, letterW * 0.7, 3);
                }
            }
            ctx.fillStyle = "rgba(255,255,255,0.55)";
            ctx.font = `${fs * 0.035}px sans-serif`;
            ctx.fillText(meaning, W / 2, wy + fs * 0.055);

            if (combo > 1) {
                ctx.fillStyle = "#ffd54a";
                ctx.font = `bold ${fs * 0.04}px sans-serif`;
                ctx.fillText(combo + " コンボ！", W / 2, wy + fs * 0.105);
            }

            if (state === S_OVER) {
                ctx.fillStyle = "rgba(0,0,0,0.65)";
                ctx.fillRect(0, 0, W, H);
                ctx.textAlign = "center";
                ctx.fillStyle = "#ff6b6b";
                ctx.font = `bold ${fs * 0.09}px sans-serif`;
                ctx.fillText("ゲームオーバー", W / 2, H * 0.35);
                ctx.fillStyle = "#fff";
                ctx.font = `bold ${fs * 0.05}px sans-serif`;
                ctx.fillText("スコア: " + score, W / 2, H * 0.46);
                ctx.fillStyle = "#ffd54a";
                ctx.font = `${fs * 0.04}px sans-serif`;
                ctx.fillText("ベスト: " + best, W / 2, H * 0.53);
                ctx.fillStyle = "#7cf9a5";
                ctx.font = `bold ${fs * 0.045}px sans-serif`;
                if (Math.sin(performance.now() / 300) > -0.3) ctx.fillText("タップしてもういちど", W / 2, H * 0.65);
            }

            ctx.restore();
        };

        const loop = (t: number) => {
            if (destroyed) return;
            const dt = Math.min(t - lastTime, 50);
            lastTime = t;
            update(dt);
            draw();
            animId = requestAnimationFrame(loop);
        };
        animId = requestAnimationFrame(loop);

        return () => {
            destroyed = true;
            cancelAnimationFrame(animId);
            clearAllTimeouts();
            window.removeEventListener("resize", resize);
            window.removeEventListener("orientationchange", handleOrientationChange);
            canvas.removeEventListener("touchstart", onDown);
            canvas.removeEventListener("touchmove", onMove);
            canvas.removeEventListener("touchend", onUp);
            canvas.removeEventListener("mousedown", onDown);
            canvas.removeEventListener("mousemove", onMove);
            canvas.removeEventListener("mouseup", onUp);
            if (audioCtx && audioCtx.state !== "closed") {
                void audioCtx.close();
            }
        };
    }, []);

    return (
        <div className="fixed inset-0 w-screen h-screen overflow-hidden bg-[#1a1a2e] touch-none select-none">
            <Link
                href="/practice"
                aria-label="練習場に戻る"
                className="fixed top-3 left-3 z-20 flex items-center justify-center w-10 h-10 rounded-full bg-slate-900/70 text-slate-200 border border-white/15 backdrop-blur-sm hover:bg-slate-800/90 hover:text-white transition-colors"
            >
                <ArrowLeft size={20} />
            </Link>
            <canvas ref={canvasRef} className="block w-full h-full" />
        </div>
    );
}
