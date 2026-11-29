# Nand2Tetris 院ゼミ後半用リポジトリ

基本ゲートから Hack Computer までを HDL で組み立て、自分で書いた Hack アセンブリを動かす。加算回路は、機能をテストで確認した上で NAND 数と最大論理段数を比較する。

[ゼミ資料（esa）](https://vdslab.esa.io/posts/9134) · [Nand2Tetris 公式教材](https://www.nand2tetris.org/course)

## セットアップ

Node.js 24.16.0 と npm 10 以上を用意し、リポジトリのルートで一度実行する。Windows では WSL などのシェルを使う。

```sh
./check setup
```

Java、ブラウザの起動、グローバルインストールは不要。依存関係を取得する初回は npm レジストリへの接続が必要。

## 授業回と検証コマンド

ディレクトリ名の `lesson-N` と `./check lesson N` の数字は、公式 Nand2Tetris の **Project 番号**。ゼミで扱う順番は次の表の「授業回」を参照する。課題ごとにソースとテストをまとめている。例えば `seminar/lesson-1/Or/` には `Or.hdl`、`Or.tst`、`Or.cmp` がある。

| 公式 Project | 授業回 | 作業フォルダ | 主な課題 | 一括検証 |
| --- | --- | --- | --- | --- |
| 1 | 第1回 | [`seminar/lesson-1/`](seminar/lesson-1) | 論理ゲート | `./check lesson 1` |
| 2 | 第1回 | [`seminar/lesson-2/`](seminar/lesson-2) | 加算器・ALU | `./check lesson 2` |
| 3 | 第2回 | [`seminar/lesson-3/`](seminar/lesson-3) | Bit・レジスタ・RAM・PC | `./check lesson 3` |
| 4 | 第3回 | [`seminar/lesson-4/`](seminar/lesson-4) | Hack ASM。ゼミ用の `KeyPixel` と `Add` も同梱 | `./check lesson 4` |
| 5 | 第4回 | [`seminar/lesson-5/`](seminar/lesson-5) | CPU・Memory・Computer。組み上げたマシンで `Add.asm` を動かす | `./check lesson 5` |
| 6 | 実演 | [`seminar/lesson-6/`](seminar/lesson-6) | アセンブラ。公式の7入力 | `./check lesson 6` |
| 7 | 実演 | [`seminar/lesson-7/`](seminar/lesson-7) | VM変換器 I。公式の5テスト | `./check lesson 7` |
| 8 | 実演 | [`seminar/lesson-8/`](seminar/lesson-8) | VM変換器 II。公式の6テスト | `./check lesson 8` |
| 9 | 第5・6回 | [`seminar/lesson-9/`](seminar/lesson-9) | Jack で左右移動・落下・衝突・着地・行消去 | `./check lesson 9` |
| 10 | 対象外 | [`seminar/lesson-10/`](seminar/lesson-10) | Jack の字句解析器・構文解析器。公式の3入力群 | `./check lesson 10` |
| 11 | 対象外 | [`seminar/lesson-11/`](seminar/lesson-11) | Jack コンパイラ。公式の6入力群 | `./check lesson 11`（検証器未対応） |
| 12 | 対象外 | [`seminar/lesson-12/`](seminar/lesson-12) | Jack によるOS。公式の8クラス | `./check lesson 12`（検証器未対応） |

全 Project に実装課題の場所を用意した。Project 6〜8・10〜12 は、ゼミで扱うかどうかと別に、公式の入力や未実装スターターを保管している。Project 6〜8・10 は Node.js 製の課題スターターを使い、公式入力と期待出力で検証する。Project 11・12 の CLI 検証は未対応で、`SKIP` と終了コード `1` を返す。対象一覧は [`seminar/lessons.mjs`](seminar/lessons.mjs) にある。

公式の配布物は [nand2tetris/projects](https://github.com/nand2tetris/projects) から取得し、原本を変えずに配置した。Project 9 の公式サンプルは [`seminar/lesson-9/official-examples/`](seminar/lesson-9/official-examples) にあり、ゲーム課題の解答には含まれない。ライセンスは [`seminar/OFFICIAL-PROJECTS-LICENSE`](seminar/OFFICIAL-PROJECTS-LICENSE)。各 Project の実装方法と課題の入口は、その課題フォルダの `README.md` に記載している。

```sh
./check lesson 1 Or
./check lesson 3 PC --isolated
./check lesson 4 KeyPixel
./check lesson 5 Computer --integrated
./check lesson 9 Movement
./check lesson 9 Board
./check lesson 6 Max
./check lesson 7 SimpleAdd
./check lesson 8 NestedCall
./check lesson 10 ArrayTest
```

### HDL と ASM の個別検証

```sh
./check And --isolated
./check ALU --integrated
./check cpu Add
./check cpu Fill
./check assemble Add  # seminar/lesson-4/Add/Add.hack を生成
./check computer Add
```

- `--isolated` は対象の HDL と組み込みの依存部品で検証する。一括検証の HDL 課題は既定で単体検証を行う。
- `--integrated` は対象のフォルダから探し、同じ Project の別課題、番号の小さい Project の順に自作 HDL を探す。`DEP` に読み込んだパスや組み込みへのフォールバックを表示する。フラグなしの個別 HDL 検証も自作部品を優先する。一括検証の `Computer` は既定で統合検証する。
- `./check cpu Fill` は公式の `FillAutomatic.tst` と `FillAutomatic.cmp` を使う。 `Memory.tst` が要求するキー入力は `./check` が与える。 `Computer` の公式テストでは、RAM の番地を直接参照するため、同じ課題フォルダにある組み込み `RAM16K.hdl` を優先する。
- 名前だけでソースを指定すると該当する課題フォルダを参照する。別のテストを使う場合は `.tst` と `.cmp` の両方のパスを渡す。

```sh
./check CPU seminar/lesson-5/CPU/CPU-external.tst seminar/lesson-5/CPU/CPU-external.cmp --isolated
./check Computer seminar/lesson-5/Computer/ComputerMax.tst seminar/lesson-5/Computer/ComputerMax.cmp --integrated
./check computer path/to/source.asm path/to/Computer.hdl path/to/test.tst path/to/expected.cmp
```

`./check computer Add` は `Add.asm` をメモリ内で機械語に変換し、`ComputerAdd.tst` の `ROM32K load Add.hack` で ROM に読み込む。別のプログラムを指定すると、既定で `Computer<プログラム名>.tst` と対応する `.cmp` を探す。

### Jack のゲームを検証して遊ぶ

第5回は `Movement.jack`、第6回は `Board.jack` を編集する。`./check lesson 9` は両方の課題をコンパイルし、組み込み OS を使って VM 上でそれぞれの `Check.jack` を実行する。失敗したケース番号の内容は `Check.jack` のコメントで確認できる。

画面で動かすときは、Web IDE の Jack エディターで、次のファイルを一つのプロジェクトに読み込んで実行する。

- 第5回は `lesson-9/Movement/` の `Main.jack` と `Movement.jack`。
- 第6回は `lesson-9/Board/` の `Main.jack` と `Board.jack`、第5回で実装した `Movement.jack`。

Web IDE のキーボード入力を有効にし、左右の矢印キーで移動、Q キーで終了する。 `Check.jack` は移動と盤面のルールを検証する。画面表示とキー操作は Web IDE で確認する。

### 結果の読み方

- `PASS` は期待どおりの動作。 `FAIL` では出力の最初の不一致やコンパイルエラーを表示する。
- 必須ファイルが欠けていると、一括検証では理由とファイル名を添えて `SKIP` と表示する。
- 一括検証は失敗しても残りを実行する。全件合格で終了コード `0`、`FAIL` または `SKIP` があれば `1`。配布直後は未実装の課題が `FAIL` になる。

### Codex・Claude Code での利用例

> `seminar/lesson-1/Or/Or.hdl` の入出力仕様と公式テストを確認し、`./check lesson 1 Or --isolated` を実行して。失敗したら最初の不一致を説明し、必要な修正は `Or.hdl` に限定して。

## ツール自体の動作確認

`./check verify` は教材とシミュレータをビルドし、一時ファイルのサンプルで HDL・ASM・Computer と一括検証の動作を確認する。参加者の実装が未完成でも実行できる。`./check --help` でコマンド一覧を表示する。

NAND数・最大論理段数の計測器は別途用意する。

このリポジトリは [nand2tetris/web-ide](https://github.com/nand2tetris/web-ide) をベースにしている。元の説明は [UPSTREAM.md](UPSTREAM.md)、開発手順は [DEVELOPMENT.md](DEVELOPMENT.md) を参照。
