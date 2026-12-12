# Emotion Runner — リアルタイム複数顔・表情認識

日本語版 | [既存の README](README.md) | [Web 版の詳細](web/README.md) | [Electron 版の詳細](desktop/electron/README.md)

カメラ映像から顔の外見上の表情を認識し、表情でランゲームを操作する学習・実験用プロジェクトです。複数顔の検出・追跡を行う認識プログラムと、ジャンプ・ブースト・攻撃・シールドを使うゲーム「Emotion Runner」を収録しています。

**表示結果は顔の外見上の分類であり、本人の本当の感情や心理状態を判断するものではありません。**

## 目次

- [実行方式](#実行方式)
- [ゲームのルールと操作](#ゲームのルールと操作)
- [Python 版のセットアップと実行](#python-版のセットアップと実行)
- [Python 版の macOS アプリ作成](#python-版の-macos-アプリ作成)
- [Web 版のセットアップと実行](#web-版のセットアップと実行)
- [Electron 版のセットアップと実行](#electron-版のセットアップと実行)
- [表情認識の仕組み](#表情認識の仕組み)
- [性能と設定の調整](#性能と設定の調整)
- [データ保存とプライバシー](#データ保存とプライバシー)
- [テストと検証](#テストと検証)
- [ファイル構成](#ファイル構成)
- [トラブルシューティングと制限](#トラブルシューティングと制限)
- [学習済みモデルとライセンス](#学習済みモデルとライセンス)

## 実行方式

3つの実行方式を並行して維持しています。Electron 版や Web 版は、既存の Python App を削除・置換するものではありません。

| 方式 | 主な技術 | 用途・特徴 |
| --- | --- | --- |
| Python 版 | OpenCV、MediaPipe、Pygame、PyInstaller | Notebook・画像・カメラでの認識実験、独立した macOS App |
| Web 版 | React、TypeScript、Canvas 2D、Web Worker、ONNX Runtime Web、Web Audio | ブラウザ内でゲームと AI 推論を実行。Python サーバーは不要 |
| Electron 版 | Electron、Web 版のゲーム・AI・モデル | Web 版を同梱した独立デスクトップアプリ。完成品の実行に Python や Node.js は不要 |

以下のコマンドは、特に記載がなければリポジトリ直下で実行します。Web／Electron の開発には **Node.js 24.x と npm 11 以上**を使用してください。Python の macOS App 作成には Python 3.12 の専用環境を推奨します。

```bash
git clone https://github.com/kai987/IoT-AI-MP0.git
cd IoT-AI-MP0
```

モデルの元ファイルはリポジトリ直下の `models/` にあります。`web/` や `desktop/electron/` だけをコピーせず、リポジトリ全体を取得してください。

## ゲームのルールと操作

キャラクターは自動的に走ります。初期ライフは **5** で、コインの取得、障害物の通過、木箱や敵の破壊などで得点します。ライフが 0 になるとゲームオーバーです。

Python のゲームウィンドウは 1280×720 です。Web／Electron も同じ論理サイズを使い、表示領域に合わせて画面を拡大・縮小します。

| 表情 | 動作 | 予備キー |
| --- | --- | --- |
| 喜び `happiness` | ジャンプ | `Space` |
| 驚き `surprise` | ブースト | `S` |
| 怒り `anger` | 攻撃 | `A` |
| 悲しみ `sadness` | シールド | `D` |
| 無表情 `neutral` | 継続する表情動作の要求を解除 | — |

表情分類に加えて、笑顔、口の開き、眉の動きなどの特徴量を動作判定に利用します。認識が不安定な場合も、予備キーでゲーム自体を操作できます。

### 継続動作と切り替え

- 同じ表情を保つと、現在の動作が完了した後に同じ動作を繰り返します。
- 動作中に表情を変えても、実行中の動作は途中で中断せず、完了後に最新の表情を確認します。
- ジャンプは着地、ブーストは 2 秒、攻撃は 0.3 秒、シールドは 2 秒または衝突での消費が1サイクルの完了条件です。
- 無表情や判定不能は、新たな動作を要求し続ける状態ではありません。一時的な認識の揺れには猶予時間を設けています。
- キーボード操作には個別のクールダウンがあります。空中で再ジャンプすることはできません。

攻撃は木箱や敵を破壊するための動作で、すべての障害物を消せるわけではありません。シールドも永続的な無敵ではなく、期限または衝突で消費されます。

### 共通キーと実行方式による違い

| キー | 操作 |
| --- | --- |
| `P` | 一時停止／再開 |
| `M` | BGM・効果音のミュート／解除 |
| `R` または `Enter` | ゲームオーバー後の再スタート |
| `Esc` | Python ゲームでは終了。Web／Electron ではメニューへ戻る。全画面中は先に全画面を解除 |

Python ゲームは開始画面で `Enter`／`Space` または「スタート」を使用します。Web／Electron はメニューの「カメラモード」「キーボードモード」から開始します。

BGM・効果音はコードから合成します。メニュー、ゲーム中、得点、4種類の動作、破壊、防御、被弾、死亡、ボタン操作などで異なる音を再生します。音量はメニューから調整できます。

## Python 版のセットアップと実行

### 依存パッケージ

選択した Python 環境に、次の依存関係を導入します。既存の環境を利用する場合は、実行時と同じインタープリターの `pip` を使用してください。

```bash
python3 -m pip install -r requirements.txt
```

`requirements.txt` は Notebook 用の Jupyter／ipywidgets も含みます。ゲームと App 作成に絞った環境には `requirements-app.txt` を使用できます。

OpenCV は `opencv-contrib-python==4.13.0.92`、MediaPipe は `mediapipe==0.10.35` を指定しています。`opencv-python` と `opencv-contrib-python` を同じ環境に併存させると `cv2` が競合するため、本プロジェクトでは contrib 版を使用します。

### Pygame ゲーム

```bash
python3 -m emotion_runner
```

```bash
# カメラなしでゲームを操作する
python3 -m emotion_runner --no-camera

# 優先して開くカメラの index を指定する
python3 -m emotion_runner --camera 0
```

カメラと AI は独立した Python プロセスで動作します。VS Code を使用する場合、Pygame ゲームは Notebook のセルではなくターミナルから起動してください。`Esc` またはウィンドウを閉じる操作でカメラプロセスも終了します。

カメラ未指定時は、取得できれば AVFoundation のデバイス名から MacBook 内蔵カメラを選択します。FFmpeg は名前取得の補助であり、必須ではありません。指定した index を開けない場合は、内蔵カメラの名前選択や index 0～5 の探索へ進みます。**index 指定は優先指定であり、内蔵カメラの選択や iPhone カメラの回避を常に保証するものではありません。**

### Jupyter Notebook

`MP-0.ipynb` を開き、使用する Python 環境のカーネルを選択します。環境を切り替えた後はカーネルを再起動し、上から順に実行してください。

- カメラには 1920×1080 を要求しますが、実際の解像度はカメラが受理した値になります。
- Notebook の映像は幅 1920px を上限に表示用画像を作り、最大 12 FPS で更新します。小さい入力映像を 1080p に拡大するわけではありません。
- 「カメラを停止」で映像取得を終了し、「画像を保存」で結果を保存します。
- `CAMERA_INDEX = None` は自動選択、数値は優先 index の指定です。

### 認識プログラムの直接実行

```bash
# カメラ認識
python3 emotion_recognition.py

# 優先カメラの指定
python3 emotion_recognition.py --camera 0

# 静止画像の認識
python3 emotion_recognition.py --image "/path/to/photo.jpg"
```

OpenCV の認識ウィンドウでは、`s` で結果を保存します。終了は `QUIT`、右クリック、ウィンドウを閉じる、またはウィンドウにフォーカスした状態で `q`／`Q`／`Esc` を使用します。これは Pygame ゲームのキー操作とは別です。

## Python 版の macOS アプリ作成

PyInstaller で Finder から起動できる `dist/Emotion Runner.app` を作成します。

### ビルド環境の準備

専用環境を新規作成する場合：

```bash
python3.12 -m venv .venv-app
source .venv-app/bin/activate
python -m pip install --upgrade pip wheel
python -m pip install -r requirements-app.txt
```

既に用意した環境を使う場合は、環境の有効化から実行します。Notebook を使わない App ビルドでは、Jupyter や IPython は不要です。

### ビルドと起動

**ビルドスクリプトは既存の `build/` と `dist/` を削除して作り直します。以前の完成 App を残したい場合は、実行前に別の場所へ退避してください。**

```bash
source .venv-app/bin/activate
scripts/build_macos_app.sh
open "dist/Emotion Runner.app"
```

```bash
# 完成 App をカメラなしで起動する
open "dist/Emotion Runner.app" --args --no-camera
```

スクリプトは単体テスト、ソース版と App 版のカメラなしスモークテスト、カメラ利用説明、署名の検証などを行います。実カメラを起動する手順ではありません。署名検証が警告となる場合もあり、正式な配布用署名・公証を保証するものではありません。

ビルドは使用する Python とネイティブ依存物のアーキテクチャを引き継ぎます。Apple Silicon は arm64、Intel Mac は x86_64 の環境を別々に用意してください。この構成は universal2 App を生成しません。

第三者への配布には Developer ID 署名と Apple の公証・stapling を別途実施します。証明書を指定する場合は `CODESIGN_IDENTITY` を使用し、認証情報や証明書は Git に保存しないでください。

## Web 版のセットアップと実行

### 開発サーバー

```bash
npm --prefix web ci
npm --prefix web run dev
```

ターミナルに表示された URL（通常は `http://localhost:5173/`）を開きます。`dev` はモデルと実行ライブラリを `web/public/generated/` に準備してから Vite を起動します。

カメラモードには HTTPS または開発用の localhost が必要です。`http://192.168.x.x/` のような LAN 内 HTTP ではカメラ API が利用できない場合があります。

「キーボードモード」はカメラの許可を要求せず、表情認識モジュール・モデル・推論用 WASM も読み込みません。カメラの許可や AI 初期化に失敗した場合も、再試行またはキーボードモードを選択できます。

### 本番ビルドとプレビュー

```bash
npm --prefix web run build
npm --prefix web run preview
```

静的ファイルは `web/dist/client/`、Sites 用 Worker は `web/dist/server/` に生成します。`preview` は既存のビルドを配信するため、生成物を削除した場合やソースを変更した場合は先にビルドしてください。

リポジトリ名に対応したサブパスを確認する場合：

```bash
VITE_BASE_PATH=/IoT-AI-MP0/ npm --prefix web run build
VITE_BASE_PATH=/IoT-AI-MP0/ npm --prefix web run preview
```

この場合は表示された `/IoT-AI-MP0/` の URL を開きます。

### 現行の公開ワークフロー

[`.github/workflows/deploy-web.yml`](.github/workflows/deploy-web.yml) は、`codex/web-site-publish` の対象ファイルの push、または手動実行を入口とします。Node.js 24 で検証・本番ビルド・E2E を実行し、`web/dist/client/` の内容を `gh-pages` ブランチへ反映する構成です。GitHub Pages の公開元設定は、この `gh-pages` ブランチを配信する構成と整合させてください。

Web の公開処理と Electron App の作成は別です。ローカルビルドが成功しただけでは、サイトの更新や公開確認が完了したことにはなりません。

## Electron 版のセットアップと実行

### 開発起動

```bash
npm --prefix web ci
npm --prefix desktop/electron ci
npm --prefix desktop/electron start
```

`start` は Web の本番ビルドを行い、モデルを含む配布物を `desktop/electron/web/` にコピーして起動します。すでに同梱用ビルドが存在する場合だけ、次の短縮起動を使用できます。

```bash
npm --prefix desktop/electron run start:built
```

Electron は `emotion-runner://app/` の専用プロトコルで同梱ファイルを読み込みます。オンラインのゲームサイトやローカル HTTP サーバーを起動する方式ではありません。

### App とインストーラーの作成

```bash
# macOS Apple Silicon 用の App
npm --prefix desktop/electron run pack:mac

# macOS 用のローカル検証用 DMG・ZIP
npm --prefix desktop/electron run dist:mac

# Windows x64 用インストーラー。Windows 上で実行する
npm --prefix desktop/electron run dist:win
```

出力先は `desktop/electron/release/`、macOS App は `desktop/electron/release/mac-arm64/Emotion Runner Electron.app` です。Python 版の `dist/Emotion Runner.app`、仮想環境、保存データとは分離しています。

上記の macOS コマンドは ad-hoc 署名のローカル検証用で、Developer ID 署名・公証は行いません。この検証ビルドだけ Hardened Runtime を無効にしますが、Chromium のサンドボックス、context isolation、Web security は有効です。正式配布には別途署名・公証の環境が必要です。

Windows の構成があることは、インストール・更新・アンインストールや実カメラの実機検証を保証しません。自動更新や GitHub Release への自動アップロードは行いません。

## 表情認識の仕組み

8クラスの表情を扱います：怒り、軽蔑、嫌悪、恐れ、喜び、無表情、悲しみ、驚き。

### Python 版

1. OpenCV の YuNet で顔と5点のランドマークを検出します。
2. ランドマークから位置・回転を合わせ、224×224 の顔画像を作ります。
3. RGB 変換と ImageNet 正規化を行い、EmotiEffLib/HSEmotion の ONNX モデルで表情を分類します。
4. MediaPipe Face Landmarker の478点と52種の blendshape から、口・眉・目の動きを抽出します。
5. 表情確率と顔動作特徴を平滑化し、ゲームに渡します。

### Web／Electron 版

1. ブラウザの `getUserMedia()` で映像を取得します。
2. 解析用の縮小フレームを Web Worker へ渡します。
3. MediaPipe Face Landmarker で顔・ランドマーク・blendshape を取得します。
4. 顔を位置合わせし、224×224 の入力を ONNX Runtime Web で分類します。
5. 表情と特徴量を時間に基づいて平滑化し、ゲームに渡します。

Web／Electron は YuNet を使用せず、MediaPipe と表情分類モデルの2モデルを配布します。ONNX 推論は WebGPU を優先し、初期化できない場合は WASM に切り替えます。MediaPipe の GPU 初期化にも CPU への代替経路があります。

### 判定不能と顔動作特徴

顔が小さい、暗い、ぼやけている、確信度が低い、上位候補が近すぎる場合などは「判定不能」を表示します。標準の表情分類設定は確信度 45%、上位2クラス差 10 ポイントを基準としますが、Web／Electron の練習画面では表情別の確信度を調整できます。分類のしきい値とゲーム動作の発動条件は別です。

ゲームの補助判定に使う主な特徴は、`mouth_open_ratio`／`mouthOpenRatio`、`jaw_open`／`jawOpen`、`brow_raise`／`browRaise`、`brow_furrow`／`browFurrow`、`smile`、`eye_wide`／`eyeWide` です。Python と TypeScript で属性名の表記が異なります。

## 性能と設定の調整

### Python 版

[`emotion_runner/settings.py`](emotion_runner/settings.py) にゲームの設定を集約しています。

| 項目 | 設定例・意味 |
| --- | --- |
| `TARGET_FPS` | 120。ゲームループ・描画の目標上限 |
| `SIMULATION_STEP`、`MAX_CATCH_UP` | 物理演算を 1/120 秒刻みで進め、長い停止後の補正は 0.25 秒までに制限 |
| `EXPRESSION_MAX_AGE` | 0.5 秒。最後に解析した画像の撮影時刻を基準に、古い表情による動作の繰り返しを停止 |
| `ANALYZE_EVERY_N_FRAMES` | 2。完全な表情分析を行うフレーム間隔 |
| `ENEMY_SPAWN_TIME` | 15.0 秒。木箱・敵の出現開始 |
| `HUD_X`、`HUD_Y`、`HUD_WIDTH`、`HUD_HEIGHT` | HUD の位置と大きさ。標準幅は 700px |
| `ACTION_TIP_CENTER_X`、`ACTION_TIP_CENTER_Y`、`ACTION_TIP_WIDTH`、`ACTION_TIP_HEIGHT` | 動作ヒントの位置と大きさ |
| `CAMERA_INDEX` | `None` で自動選択、数値で優先 index を指定 |
| `AUDIO_*` | マスター音量、BGM、効果音、音量の上下限・変更幅 |

認識側の設定は [`emotion_recognition.py`](emotion_recognition.py) の `EMOTION_CONFIDENCE_THRESHOLD`、`EMOTION_MARGIN_THRESHOLD`、`MIN_FACE_SHARPNESS` などにあります。

### Web／Electron 版

[`web/src/RuntimeSettings.ts`](web/src/RuntimeSettings.ts) に性能・安定化の設定、[`web/src/game/Settings.ts`](web/src/game/Settings.ts) にゲームの設定があります。

| モード | 描画上限 | 撮影要求 | 解析幅の上限 | AI FPS の初期値→上限 |
| --- | ---: | --- | ---: | --- |
| 省電力 | 30 FPS | 640×360／30 FPS | 480px | 8→10 |
| バランス（既定） | 60 FPS | 1280×720／30 FPS | 640px | 12→15 |
| 高性能 | 120 FPS | 1920×1080／30 FPS | 960px | 20→20 |

これらは要求値・上限であり、達成保証ではありません。実際の撮影解像度・カメラ FPS・解析入力・AI FPS は右上パネル、ゲームの描画 FPS はゲーム欄に表示します。

3つの版でゲームの物理演算を 120 Hz で更新します。一時停止中はスキルの残り時間やクールダウンも止まります。Web／Electron では、撮影要求の FPS と解析間隔から解析頻度の上限を決め、実際の処理時間に応じて次の解析時刻を調整します。カメラと AI の FPS は直近約 1 秒の実測値で、最初の 1 フレームだけでは 0 と表示されます。

「表情を練習・調整」では、5種類の表情の確信度を 40～85% の範囲で調整できます。まず「無表情を測定」を押して 3 秒間正面を向きます。続いて、練習する表情を 3 秒ずつ 2 回測定します。

- 「表情一致」は目標の表情と一致した割合です。「発動条件クリア」は、その表情で新しい動作を始めるための条件も満たした割合です。どちらも測定中の全判定を分母とします。
- 各回で条件を満たしたサンプルが 6 件以上かつ全体の半数以上あると、有効な測定として数えます。2 回分の結果から確信度の目安を表示します。無表情との差が十分な場合は、笑顔・眉の収縮・口の開きのうち、その動作に対応するしきい値も提案します。
- 「推奨値を適用」で設定を端末に保存します。「感度を初期値に戻す」で元に戻せます。測定は個人の操作を調整するためのもので、モデルの一般的な正解率は表しません。

「処理時間・入力遅延」には、撮影・縮小、顔検出、整列・品質、表情分類、安定化の処理時間と、直近60結果の入力遅延 P50／P95 を表示します。この遅延には、表情保持の確認時間や技能の待機時間は含みません。

タブやウィンドウが非表示になると、ゲームと新規フレームの取得・推論を一時停止します。モデルとカメラ接続は保持するため、カメラの使用表示が残る場合があります。復帰後は新しい表情を取得し、ゲームは `P` で手動再開します。完全にカメラを解放する場合は停止ボタンかメニューを使用します。

カメラの切断時や、初回推論後に映像が 2.5 秒間途切れた場合はゲームを一時停止します。元のカメラを特定できる場合は同じ機器に 1 回再接続します。復旧後は `P` で再開してください。接続できない場合はメニューでカメラを選び直すか、「キーボードで続ける」を選択できます。

## データ保存とプライバシー

映像・顔画像・表情履歴を外部 AI API に送って分類する構成ではありません。Python は端末内、Web は現在のブラウザ内、Electron は同梱したランタイム内で処理します。

| 方式 | 保存先・内容 |
| --- | --- |
| Python：最高得点 | macOS の `~/Library/Application Support/Emotion Runner/high_score.json` |
| Python：実行ログ | `~/Library/Logs/Emotion Runner/EmotionRunner.log` |
| Python：保存画像 | 完成 App は `~/Pictures/Emotion Runner/`、ソース実行はプロジェクト直下 |
| Web：最高得点・設定 | 現在のオリジンの `localStorage`。音量、ミュート、操作モード、カメラ ID、性能モード、表情別しきい値など |
| Electron：最高得点・設定 | 専用プロファイル内の `localStorage`。Python／ブラウザ版から自動移行しない |

Python のテスト用データ保存先は `EMOTION_RUNNER_DATA_DIR` で変更できます。旧 `emotion_runner/data/high_score.json` が存在し、新しい保存先が未作成なら初回に移行します。完成 App の内部には最高得点や画像を書き込みません。

Electron の専用プロファイルは macOS では `~/Library/Application Support/Emotion Runner Electron/`、Windows では `%APPDATA%/Emotion Runner Electron/` です。起動・失敗のログ `desktop.log` もこの中に保存し、映像や表情履歴は記録しません。

Web／Electron は顔画像や表情履歴を `localStorage` に保存しません。Web の設定はブラウザのサイトデータ、Electron の設定は専用プロファイルで、それぞれ独立して管理されます。Web の保存値を削除する場合は、ブラウザのサイトデータ設定を使用してください。Web の初回表示にはサイトのファイル・モデル・WASM の取得が必要で、Service Worker による完全オフライン対応は実装していません。Electron はモデルを同梱します。

Electron は外部ナビゲーション、ポップアップ、外部ネットワーク通信などを制限します。MediaPipe が診断ログの送信を試みる場合も CSP と通信ポリシーで遮断します。この遮断メッセージと、モデル初期化や推論の失敗は区別してください。

## テストと検証

### Python

依存関係を導入した Python 環境で実行します。

```bash
python3 -m unittest discover -s tests -v
python3 -m emotion_runner --smoke-test --seed 7
```

### Web

```bash
npm --prefix web run check

# 初回のみ、E2E 用 Chromium を準備する
cd web
npx playwright install chromium
cd ..

# 開発サーバーと本番ビルドをそれぞれ検証する
npm --prefix web run test:e2e:dev
npm --prefix web run test:e2e
```

`check` は配布用資産の準備、SHA-256 検証、型検査、Lint、単体テスト、本番ビルド、配布物検査を行います。E2E は別コマンドで、本番 E2E の前には `check` または `build` で生成物を用意します。

### Electron

```bash
npm --prefix desktop/electron test
npm --prefix desktop/electron run build
npm --prefix desktop/electron run test:smoke
```

完成 App を検証する場合：

```bash
npm --prefix desktop/electron run test:smoke -- --executable "/absolute/path/Emotion Runner Electron.app/Contents/MacOS/Emotion Runner Electron"
```

ブラウザ E2E と Electron のスモークテストは合成カメラを使います。実カメラの権限、本人の表情精度、Windows のインストール、ネイティブな非表示操作などの実機確認とは別です。Electron のテスト結果・画像・ログは既定で OS の一時ディレクトリへ保存し、`--evidence-dir` で変更できます。

現行の [Electron CI](.github/workflows/check-electron.yml) は、対象ファイルの `main`／`codex/electron-*` への push で軽量検証を実行します。対象の PR または手動実行では macOS ARM64／Windows x64 のソース版・同梱版検証も行います。自動公開は行いません。

## ファイル構成

```text
IoT-AI-MP0/
├── README.md                  # 既存の説明
├── README.ja.md               # この日本語版
├── MP-0.ipynb                 # 認識実験用 Notebook
├── emotion_recognition.py     # Python の顔・表情認識
├── emotion_runner/            # Python/Pygame ゲーム
├── app_main.py                # Python App の入口
├── requirements.txt           # Notebook を含む Python 依存関係
├── requirements-app.txt       # Python ゲーム・App 作成用依存関係
├── EmotionRunner.spec         # PyInstaller の設定
├── scripts/build_macos_app.sh # Python macOS App のビルド
├── models/                    # 元モデルとライセンス
├── tests/                     # Python テスト
├── web/
│   ├── src/                   # UI、ゲーム、Worker、認識処理
│   ├── public/                # アイコンなどの静的入力資産
│   ├── model-manifest.json    # 配布するモデルとハッシュ
│   ├── scripts/               # 資産の準備・検査
│   └── tests/e2e/             # Playwright テスト
├── desktop/electron/
│   ├── src/                   # メインプロセスとローカル配信
│   ├── packaging/             # アイコン・権限設定
│   ├── scripts/               # Web 同梱・アイコン作成
│   └── test/                  # ポリシー・スモークテスト
└── .github/workflows/         # 検証と公開処理
```

`build/`、`web/dist/`、`web/public/generated/`、`desktop/electron/web/` などは再生成する出力です。清掃後は Web の `build`、Electron の `start`／`build` などで必要な生成物を復元します。`web/public/` 全体、元モデル、アイコン、依存関係、完成 App、提出資料を生成物と混同しないでください。

## トラブルシューティングと制限

| 症状 | 確認すること |
| --- | --- |
| カメラを開けない | OS とブラウザのカメラ権限、他のアプリの使用状態、実際のカメラ選択を確認する |
| macOS の権限を変えても反映しない | 対象の App／ブラウザ／VS Code を完全に終了して起動し直す。完成 App の権限と VS Code の権限は別 |
| Notebook で `cv2` の機能がない | カーネルと依存関係を導入した Python が一致するか確認し、カーネルを再起動する |
| Web でカメラ API がない | HTTPS または localhost で開く。静的 HTML の直接表示や LAN 内 HTTP と区別する |
| AI の初期化が遅い | 初回のモデル・WASM 読み込みと初回推論を待つ。開始までの秒数は機器・通信・バックエンドによって変わる |
| WebGPU が使えない | カメラパネルの WASM への切り替えを確認する。必要なら省電力モードを使用する |
| 判定不能が多い | 顔を正面に向け、眉・口・目を隠さず、逆光や強い影を避ける。顔が十分な大きさで映るよう調整する |
| 生成物の清掃後に preview や `start:built` が開かない | 対応する `build` または Electron の `start` を先に実行する |

しきい値を下げると動作しやすくなる一方、誤分類や誤発動も増えます。表示される確信度は正解率を保証する値ではありません。照明、角度、遮蔽、個人差による影響を受けます。

Python の複数顔トラッキングは、人が交差したり画面外へ出たりすると ID が変わる場合があります。Web／Electron のゲームは操作対象の顔を使うため、Python の複数顔認識プログラムと同じ追跡仕様ではありません。

## 学習済みモデルとライセンス

| ファイル | 用途 | 使用する版 | ライセンス |
| --- | --- | --- | --- |
| `face_detection_yunet_2023mar.onnx` | YuNet 顔検出 | Python | MIT |
| `enet_b0_8_best_vgaf.onnx` | EmotiEffLib/HSEmotion の8表情分類 | Python／Web／Electron | Apache License 2.0 |
| `face_landmarker.task` | 顔ランドマーク・blendshape | Python／Web／Electron | Apache License 2.0 |

取得元と SHA-256 は [`models/MODEL_SOURCES.md`](models/MODEL_SOURCES.md)、ライセンス本文は [`LICENSE-YUNET.txt`](models/LICENSE-YUNET.txt)、[`LICENSE-EMOTIEFFLIB.txt`](models/LICENSE-EMOTIEFFLIB.txt)、[`LICENSE-MEDIAPIPE.txt`](models/LICENSE-MEDIAPIPE.txt) を参照してください。

旧 SSD/Caffe と FERPlus のモデルは比較・参照用に残していますが、標準の認識経路では読み込みません。Web／Electron の配布物にはこれらの旧モデルを含めません。
