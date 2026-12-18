# Zougo (`etymology-quest`)

造語法メソッド（word-creation method）に基づき、英単語を部品（morpheme）に分解・組み立てて学ぶ Next.js アプリと、単語スライスミニゲーム **Word Slicer**（`/word-slicer`）の統合リポジトリです。

## 主な機能

- **Path & Lessons (`/`, `/course/[courseId]`, `/lesson/[wordId]`)**: 語根・接頭辞・接尾辞を分解と組み立てで学ぶレッスン。
- **Practice (`/practice`)**:
  - **Time Attack (`/speedrun`)**: 制限時間内の語源分解チャレンジ。
  - **分解して覚える (`/practice/study`)**: 自分のペースで語源を分解して意味を確認。
  - **穴埋め (`/practice/cloze`)**: 欠けた部品を思い出して埋める想起練習。
  - **言葉を組み立てる (`/practice/build`)**: 部品を組み合わせて単語を作る自由演習。
  - **Word Slicer (`/word-slicer`)**: 飛んでくるアルファベットをスワイプで斬って英単語を完成させるミニゲーム。
- **Dictionary (`/dictionary`) & Progress (`/profile`)**: 語源辞書、SRS 復習、連続学習日数（お休み札対応）。

## 開発コマンド

```bash
npm install
npm run dev      # 開発サーバー (http://localhost:3000)
npm run lint     # ESLint
npm test         # Vitest ユニット・データ検証テスト
npm run build    # 本番ビルド
```

## 統合されたリポジトリ

- `koukidel/etymology-quest`（旧 `etymology-drops`）: 本リポジトリ（メイン）
- `koukidel/etymology-quest-legacy`（アーカイブ）: 初期 React + Vite プロトタイプ
- `koukidel/word-slicer-legacy`（アーカイブ）: 単体 HTML5 Canvas ミニゲーム（`/word-slicer` に統合）
