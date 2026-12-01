# Nand2Tetris 院ゼミ後半用リポジトリ

基本ゲートから Hack Computer までを HDL で組み立て、自分で書いた Hack アセンブリを動かす。加算回路は、機能をテストで確認した上で NAND 数と最大論理段数を比較する。

[ゼミ資料（esa）](https://vdslab.esa.io/posts/9134) · [Nand2Tetris 公式教材](https://www.nand2tetris.org/course)

## セットアップ

Node.js 24.16.0 と npm 10 以上を用意し、Mac・Windows・WSL のいずれもリポジトリのルートで一度実行する。

```sh
npm run setup
```

Java、ブラウザの起動、グローバルインストールは不要。依存関係を取得する初回は npm レジストリへの接続が必要。

### ブラウザで課題を編集する

初回セットアップ後、リポジトリのルートで次を実行し、表示された URL を開く。通常は `http://localhost:5173/web-ide/`。HDL は `/chip`、ASM は `/asm`、Jack は `/compiler` を開く。ポートが使用中なら表示された別のポートを使う。

```sh
npm run web
```

Windows の PowerShell でも同じ `npm run web` を使う。WSL では WSL 側のリポジトリで `npm run setup` と `npm run web` を実行し、Windows 側のブラウザから表示された localhost のアドレスを開く。WSL の localhost 転送が使えない環境ではこの方法で接続できないため、WSL のネットワーク設定を確認する。ブラウザ固有のフォルダアクセス API は使わず、Mac・Windows の Chrome、Safari、Zen、Dia などから同じローカル HTTP ページを開く構成にしている。

各画面で `seminar/` の課題を選ぶと、次の実ファイルを直接開く。教材をコピーする操作は不要。

| 画面 | 同期するファイル | 選び方 |
| --- | --- | --- |
| Hardware Simulator (`/chip`) | Project 1・2・3・5 の HDL | Project と Chip を選ぶ |
| Assembler (`/asm`) | Project 4 の ASM | Source 欄で課題を選ぶ |
| Jack Compiler (`/compiler`) | Project 9・12 の Jack | Source 欄で課題を選ぶ。`9/Board` は `Movement.jack` も自動で開く |

編集は約0.6秒後にディスクへ自動保存され、CLI や AI エージェントによる変更は、画面に戻ったとき、または表示中なら約3秒以内に読み込む。小さな状態表示に保存・同期の時刻が出る。保存ボタンでも即時保存できる。ブラウザとディスクを同時に編集して競合した場合は、`seminar/` のディスク版が優先され、ブラウザの未保存編集は破棄される。

HDL の **Builtin** は別のスイッチで、オンにすると組み込み部品を表示してエディタを読み取り専用にする。課題を書くときは Builtin をオフにする。

同期するのは **ローカル開発サーバーの HDL・ASM・Jack ソース**。Project 6〜8・10〜11 の `.mjs` は CLI で編集する。公開版 Web IDE、CPU・VM 実行画面、手動で開いた別のファイル・フォルダには同期しない。公式テストでの最終確認は `npm run lesson -- N 課題名` で行う。ブラウザで別の作業フォルダを開いている間は、そのフォルダを優先する。

CLI だけで進める場合も、以下の npm scripts を使う。引数を渡すときはスクリプト名の後に `--` を入れる。例えば `npm run lesson -- 1`。Mac・Windows・WSL で同じコマンドを使える。

| コマンド | 用途 |
| --- | --- |
| `npm run setup` | 初回の依存関係取得と配布ツールの確認 |
| `npm run web` | ローカル Web IDE の起動 |
| `npm run lesson -- 1` | 公式 Project 1 の課題を一括検証 |
| `npm run hdl -- And --isolated` | HDL ファイルを個別検証 |
| `npm run cpu -- Add` | ASM を CPU シミュレータで検証 |
| `npm run assemble -- Add` | ASM から `.hack` を生成 |
| `npm run computer -- Add` | 自作 Computer で ASM を検証 |
| `npm run jack -- Movement` | Jack 課題を個別検証 |
| `npm run analyze -- Xor` | 組合せ回路の NAND 数と最大論理段数を計測 |
| `npm run verify` | 課題の完成度と独立に配布ツールを確認 |

## 授業回と検証コマンド

ディレクトリ名の `lesson-N` と `npm run lesson -- N` の数字は、公式 Nand2Tetris の **Project 番号**。ゼミで扱う順番は次の表の「授業回」を参照する。課題ごとにソースとテストをまとめている。例えば `seminar/lesson-1/Or/` には `Or.hdl`、`Or.tst`、`Or.cmp` がある。

| 公式 Project | 授業回 | 作業フォルダ | 主な課題 | 一括検証 |
| --- | --- | --- | --- | --- |
| 1 | 第1回 | [`seminar/lesson-1/`](seminar/lesson-1) | 論理ゲート | `npm run lesson -- 1` |
| 2 | 第1回 | [`seminar/lesson-2/`](seminar/lesson-2) | 加算器・ALU | `npm run lesson -- 2` |
| 3 | 第2回 | [`seminar/lesson-3/`](seminar/lesson-3) | Bit・レジスタ・RAM・PC | `npm run lesson -- 3` |
| 4 | 第3回 | [`seminar/lesson-4/`](seminar/lesson-4) | Hack ASM。ゼミ用の `KeyPixel` と `Add` も同梱 | `npm run lesson -- 4` |
| 5 | 第4回 | [`seminar/lesson-5/`](seminar/lesson-5) | CPU・Memory・Computer。組み上げたマシンで `Add.asm` を動かす | `npm run lesson -- 5` |
| 6 | 実演 | [`seminar/lesson-6/`](seminar/lesson-6) | アセンブラ。公式の7入力 | `npm run lesson -- 6` |
| 7 | 実演 | [`seminar/lesson-7/`](seminar/lesson-7) | VM変換器 I。公式の5テスト | `npm run lesson -- 7` |
| 8 | 実演 | [`seminar/lesson-8/`](seminar/lesson-8) | VM変換器 II。公式の6テスト | `npm run lesson -- 8` |
| 9 | 第5・6回 | [`seminar/lesson-9/`](seminar/lesson-9) | Jack のテトリス。7種類のピース、回転、行消去、得点 | `npm run lesson -- 9` |
| 10 | 対象外 | [`seminar/lesson-10/`](seminar/lesson-10) | Jack の字句解析器・構文解析器。公式の3入力群 | `npm run lesson -- 10` |
| 11 | 対象外 | [`seminar/lesson-11/`](seminar/lesson-11) | Jack コンパイラ。公式の6入力群 | `npm run lesson -- 11` |
| 12 | 対象外 | [`seminar/lesson-12/`](seminar/lesson-12) | Jack によるOS。公式の8クラス | `npm run lesson -- 12` |

全 Project に実装課題の場所を用意した。Project 6〜8・10〜12 は、ゼミで扱うかどうかと別に、公式の入力を保管している。Project 6〜8・10 は公式入力と期待出力で検証する。Project 11 は生成 VM の構文と実行を確認する。対話入力が必要な Average はコンパイルと VM 構文の確認まで行う。Project 12 は自作 OS をまとめて VM で実行し、Math・Array・Memory は公式の `.cmp` とも照合する。対象一覧は [`seminar/lessons.mjs`](seminar/lessons.mjs) にある。

解答ブランチ `solution/lesson-N` は Project 1 から N までの実装を含む。`solution/all` は全 Project の実装を含む。`main` は演習用のスターターとして使える。

公式の配布物は [nand2tetris/projects](https://github.com/nand2tetris/projects) から取得し、原本を変えずに配置した。Project 9 の公式サンプルは [`seminar/lesson-9/official-examples/`](seminar/lesson-9/official-examples) にあり、ゲーム課題の解答には含まれない。ライセンスは [`seminar/OFFICIAL-PROJECTS-LICENSE`](seminar/OFFICIAL-PROJECTS-LICENSE)。各 Project の実装方法と課題の入口は、その課題フォルダの `README.md` に記載している。

```sh
npm run lesson -- 1 Or
npm run lesson -- 3 PC --isolated
npm run lesson -- 4 KeyPixel
npm run lesson -- 5 Computer --integrated
npm run lesson -- 9 Movement
npm run lesson -- 9 Board
npm run lesson -- 6 Max
npm run lesson -- 7 SimpleAdd
npm run lesson -- 8 NestedCall
npm run lesson -- 10 ArrayTest
npm run lesson -- 11 Seven
npm run lesson -- 12 Math
```

### HDL と ASM の個別検証

```sh
npm run hdl -- And --isolated
npm run hdl -- ALU --integrated
npm run cpu -- Add
npm run cpu -- Fill
npm run assemble -- Add  # seminar/lesson-4/Add/Add.hack を生成
npm run computer -- Add
npm run jack -- Movement
```

- `--isolated` は対象の HDL と組み込みの依存部品で検証する。一括検証の HDL 課題は既定で単体検証を行う。
- `--integrated` は対象のフォルダから探し、同じ Project の別課題、番号の小さい Project の順に自作 HDL を探す。`DEP` に読み込んだパスや組み込みへのフォールバックを表示する。フラグなしの個別 HDL 検証も自作部品を優先する。一括検証の `Computer` は既定で統合検証する。
- `npm run cpu -- Fill` は公式の `FillAutomatic.tst` と `FillAutomatic.cmp` を使う。 `Memory.tst` が要求するキー入力は検証ツールが与える。 `Computer` の公式テストでは、RAM の番地を直接参照するため、同じ課題フォルダにある組み込み `RAM16K.hdl` を優先する。
- 名前だけでソースを指定すると該当する課題フォルダを参照する。別のテストを使う場合は `.tst` と `.cmp` の両方のパスを渡す。

```sh
npm run hdl -- CPU seminar/lesson-5/CPU/CPU-external.tst seminar/lesson-5/CPU/CPU-external.cmp --isolated
npm run hdl -- Computer seminar/lesson-5/Computer/ComputerMax.tst seminar/lesson-5/Computer/ComputerMax.cmp --integrated
npm run computer -- path/to/source.asm path/to/Computer.hdl path/to/test.tst path/to/expected.cmp
```

`npm run computer -- Add` は `Add.asm` をメモリ内で機械語に変換し、`ComputerAdd.tst` の `ROM32K load Add.hack` で ROM に読み込む。別のプログラムを指定すると、既定で `Computer<プログラム名>.tst` と対応する `.cmp` を探す。

### 回路の NAND 数と論理段数

```sh
npm run analyze -- Xor
npm run analyze -- FullAdder
npm run analyze -- Add16 --integrated
npm run analyze -- ALU --path
```

Project 1・2 の**組合せ回路**が対象。`NAND数` は依存回路を展開した NAND インスタンス数、`最大論理段数` は入力・定数から出力までの最長 NAND 経路。`--path` は経路上のゲートをすべて表示する。実時間やトランジスタ数は測らない。未接続の出力、循環した配線、順序回路はエラーにする。

既定の `--isolated` は対象 HDL だけを使い、依存先を [`analyze-references.mjs`](seminar/analyze-references.mjs) の固定 NAND 回路で換算する。`--integrated` は手元の依存 HDL を優先し、読み込み元を `DEP` に表示する。未実装の依存 HDL が存在すればエラーになる。数値は参照回路の構成に依存するので、比較するときは同じモードを使う。これは機能テストではないため、`npm run lesson -- N` も実行する。

### Jack のゲームを検証して遊ぶ

第5回は `Movement.jack`、第6回は `Board.jack`・`Piece.jack`・`Game.jack` を編集する。全ブランチで同じファイル構成と `Check.jack` を使う。`main` と Project 8 以前のブランチは重要な関数が TODO のスターター、Project 9 以降の解答ブランチと `solution/all` は7種類のピース、回転、落下、行消去、得点、ゲームオーバーを含む完成版。`npm run lesson -- 9` は両課題をコンパイルし、組み込み OS を使って VM 上で `Check.jack` を実行する。

`solution/all` の完成版で遊ぶときは `npm run web` で `/web-ide/compiler` を開き、Source の **Project 9/Board** を選んで **Compile → Run**。Board の4ファイルと `Movement.jack` が自動で読み込まれ、VM 画面でゲームが高速で自動開始する。**Enable Keyboard** をオンにして、←・→で移動、↑で回転、↓で加速、Space で即時落下、Q で終了。`Check.jack` は検証専用で、ゲーム実行時には読み込まない。

### 結果の読み方

- `PASS` は期待どおりの動作。 `FAIL` では出力の最初の不一致やコンパイルエラーを表示する。
- 必須ファイルが欠けていると、一括検証では理由とファイル名を添えて `SKIP` と表示する。
- 一括検証は失敗しても残りを実行する。全件合格で終了コード `0`、`FAIL` または `SKIP` があれば `1`。配布直後は未実装の課題が `FAIL` になる。

### Codex・Claude Code での利用例

> `seminar/lesson-1/Or/Or.hdl` の入出力仕様と公式テストを確認し、`npm run lesson -- 1 Or --isolated` を実行して。失敗したら最初の不一致を説明し、必要な修正は `Or.hdl` に限定して。

## ツール自体の動作確認

`npm run verify` は教材とシミュレータをビルドし、一時ファイルのサンプルで HDL・ASM・Computer と一括検証の動作を確認する。参加者の実装が未完成でも実行できる。`npm run` でコマンド一覧を表示する。

NAND数・最大論理段数の計測器は別途用意する。

このリポジトリは [nand2tetris/web-ide](https://github.com/nand2tetris/web-ide) をベースにしている。元の説明は [UPSTREAM.md](UPSTREAM.md)、開発手順は [DEVELOPMENT.md](DEVELOPMENT.md) を参照。

### Project 1〜9をつなぎ、自作Computerでテトリスを実行する

```sh
npm run game:build   # Jack → VM → ASM → Hack機械語
npm run game:verify  # 同じ経路で Check.jack を自作HDL上で実行
npm run game        # 変換して http://127.0.0.1:5174 を起動
```

Project 1〜5・6・8・9の実装が必要。Project 8の完成したVM変換器がProject 7の命令も処理する。未実装のmainでは起動に失敗する。完成版は `solution/lesson-9` 以降または `solution/all` を使う。

ゲームは提供済みJackコンパイラと `seminar/runtime/os/` の配布OSを使い、手元の `lesson-8/VMTranslator/VMTranslator.mjs` と `lesson-6/Assembler/Assembler.mjs` を実行する。生成物は `.seminar-game/`。Project 10〜12の自作実装は不要。

起動時は自作CPUが初回の盤面を描画するまで待ち、完了後にURLを表示する。ブラウザでは初めからブロックが表示される。実行ボタンを押し、画面にフォーカスして矢印キー・Spaceで操作する。描画途中の消去状態は表示せず、完成したフレームを保持する。画面描画はVM Emulatorより遅く、起動にも時間がかかる。命令数ではなく表示される cycles が進んでいるか確認する。ソース変更後はサーバーを終了し `npm run game` を再実行する。

CPU・Memory・ALU・PCなどを手元のHDLからビット単位の回路へ展開して実行する。CPU EmulatorのCPUへ置き換えない。Nand・DFF・ARegister・DRegister・RAM16K・ROM32K・Screen・Keyboardはハードウェアの基本部品として組み込みを使い、`DEP` に読み込み元を表示する。大容量RAMを全ゲートに展開しない点はComputerの公式テストと同じ方針。一般的なHDLデバッガーではなく、Hack Computer向けの実行器。

ROM32Kを超えるゲーム・変換器の出力はエラーになる。配布OSの文字表示はテトリスで使う文字と数字の小型フォントに限定している。`game:verify` はゲームの有限なロジック検証で、操作感と描画速度はブラウザで確認する。
