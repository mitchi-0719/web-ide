# Nand2Tetris ゼミ用 Web IDE

NAND から Hack Computer を作り、Hack ASM と Jack のプログラムを動かす教材です。`main` は演習用の未実装スターター、`solution/lesson-N` は公式 Project 1〜N の累積解答、`solution/all` は全 Project の解答です。

[ゼミ資料](https://vdslab.esa.io/posts/9134) · [公式コース](https://www.nand2tetris.org/course) · [上流 Web IDE の説明](UPSTREAM.md)

## まず使う

Node.js **24.16.0** と npm **10 以上**を用意し、リポジトリのルートで実行します。Java とグローバルインストールは不要です。

```sh
npm run setup             # 初回のみ。依存関係を取得し、配布ツールを検証
npm run web               # ブラウザで HDL を編集するとき
npm run lesson -- 1       # 公式 Project 1 を一括検証
```

`npm run web` の後、表示された URL の `/web-ide/chip` を開きます。通常は <http://localhost:5173/web-ide/chip> です。ポートが変わったら、ターミナルに表示された番号を使ってください。CLI だけで進める場合、ブラウザは不要です。

| 環境 | 開き方 |
| --- | --- |
| macOS・Windows | リポジトリで `npm run web` を実行し、同じマシンのブラウザで開く |
| WSL | WSL 側で `npm run setup` と `npm run web` を実行し、Windows 側のブラウザで localhost を開く |

Chrome、Safari、Zen、Dia などで利用できます。WSL から localhost に接続できない場合は、WSL の localhost 転送設定を確認してください。初回の `npm run setup` には npm レジストリへの接続が必要です。

## 課題の場所と一括検証

`lesson-N` の N は**ゼミの授業回ではなく、公式 Nand2Tetris の Project 番号**です。各課題は `seminar/lesson-N/課題名/` にまとまっています。HDL なら同じフォルダの `.hdl`・`.tst`・`.cmp` を見てから編集してください。`fixtures/` と公式の期待値は変更しません。

| 公式 Project | ゼミでの扱い | 編集する場所・内容 | 一括検証 |
| --- | --- | --- | --- |
| 1 | 第1回 | [`lesson-1`](seminar/lesson-1)：基本ゲート | `npm run lesson -- 1` |
| 2 | 第1回 | [`lesson-2`](seminar/lesson-2)：加算器、ALU | `npm run lesson -- 2` |
| 3 | 第2回 | [`lesson-3`](seminar/lesson-3)：Bit、Register、RAM、PC | `npm run lesson -- 3` |
| 4 | 第3回 | [`lesson-4`](seminar/lesson-4)：Hack ASM。Add、KeyPixel、Mult、Fill | `npm run lesson -- 4` |
| 5 | 第4回 | [`lesson-5`](seminar/lesson-5)：CPU、Memory、Computer | `npm run lesson -- 5` |
| 6 | 実演 | [`lesson-6`](seminar/lesson-6)：アセンブラ | `npm run lesson -- 6` |
| 7 | 実演 | [`lesson-7`](seminar/lesson-7)：VM 変換器 I | `npm run lesson -- 7` |
| 8 | 実演 | [`lesson-8`](seminar/lesson-8)：VM 変換器 II | `npm run lesson -- 8` |
| 9 | 第5・6回 | [`lesson-9`](seminar/lesson-9)：Jack の Movement、Board | `npm run lesson -- 9` |
| 10 | 追加課題 | [`lesson-10`](seminar/lesson-10)：Jack 構文解析器 | `npm run lesson -- 10` |
| 11 | 追加課題 | [`lesson-11`](seminar/lesson-11)：Jack コンパイラ | `npm run lesson -- 11` ※ |
| 12 | 追加課題 | [`lesson-12`](seminar/lesson-12)：Jack OS | `npm run lesson -- 12` ※ |

※ `main` には Project 11・12 のスターターがありますが、CLI 検証器はまだ対応していません。`SKIP` と終了コード `1` を返します。解答ブランチでは検証器も実装済みです。検証対象の一覧は [`seminar/lessons.mjs`](seminar/lessons.mjs) にあります。

## よく使うコマンド

引数を渡すときは **`npm run コマンド -- 引数`** と書きます。どのコマンドもリポジトリのルートで実行します。

| やりたいこと | コマンド |
| --- | --- |
| 1 課題だけ検証する | `npm run lesson -- 1 Or` |
| HDL を単体検証する | `npm run hdl -- And --isolated` |
| HDL を自作部品と組み合わせて検証する | `npm run hdl -- ALU --integrated` |
| ASM を CPU シミュレータで検証する | `npm run cpu -- Add` |
| ASM から `.hack` を作る | `npm run assemble -- Add` |
| 自作 Computer で ASM を実行する | `npm run computer -- Add` |
| Jack のゲーム課題を検証する | `npm run jack -- Movement` |
| 配布ツール自体を確認する | `npm run verify` |

`npm run cpu -- Fill` は公式の `FillAutomatic.tst` と `.cmp` を使います。名前で指定できないテストは、ソース・`.tst`・`.cmp` のパスを渡せます。例：`npm run hdl -- CPU path/to/CPU.tst path/to/CPU.cmp --isolated`。

### HDL の検証モード

| モード | 依存部品 | 使う場面 |
| --- | --- | --- |
| `--isolated` | 対象だけ自作 HDL、依存先は原則組み込み | その課題を実装中。前の課題が未完成でも確認できる |
| `--integrated` | 同じ Project と以前の Project の自作 HDL を優先し、読み込み元を `DEP` に表示 | 複数の自作部品を組み合わせて確認する |
| フラグなし | 個別 HDL は自作依存部品を優先。一括検証の HDL は単体検証 | 普段の個別検証・進捗確認 |

一括検証でも `npm run lesson -- 2 --integrated` のように切り替えられます。Project 5 の Computer は既定で統合検証です。`DEP ... BUILTIN` は組み込み部品を使ったことを示します。

### 結果の読み方

| 表示 | 意味 |
| --- | --- |
| `PASS` | 期待結果と一致 |
| `FAIL` | 不一致または実行エラー。続く行に最初の不一致などを表示 |
| `SKIP` | 必須ファイルの欠落、または検証器の未対応。成功扱いにはしない |

一括検証は失敗しても可能な限り次を実行し、最後に成功・失敗・未実行数を表示します。**全件 PASS なら終了コード `0`、FAIL または SKIP があれば `1`** です。スターターの課題が `FAIL` になるのは正常です。`npm run verify` は配布ツールの確認で、課題の完成度とは独立しています。

## ブラウザとローカルファイルの同期

ローカルの `/web-ide/chip` で Project 1・2・3・5 の HDL を選ぶと、対応する `seminar/lesson-N/課題名/課題名.hdl` がエディタに開きます。AI エージェントも同じファイルを直接編集できます。

| 動作 | 内容 |
| --- | --- |
| ブラウザで編集 | 約 0.6 秒後に自動保存。**保存**ボタンでも保存できる |
| CLI・AI で編集 | ブラウザが表示中なら約 3 秒以内、画面に戻ったときにも読み直す |
| 同時編集の競合 | ディスクの `seminar/` を優先し、ブラウザの未保存編集は破棄する |
| 状態表示 | HDL エディタに同期時刻と競合を控えめに表示 |
| **Builtin** をオン | 組み込み部品を表示し、エディタは読み取り専用になる |

公開版 Web IDE や Assembly・CPU・Jack の画面はこの自動同期の対象外です。ブラウザで別の作業フォルダを開いている間も、そのフォルダが優先されてゼミ用の同期は止まります。最終確認には CLI の公式テストを使ってください。

## Jack のゲーム課題

Project 9 の `Movement.jack` と `Board.jack` は、`npm run lesson -- 9` で `Check.jack` を VM 上で実行します。失敗時に出るケース番号は各 `Check.jack` のコメントで確認できます。画面で遊ぶ場合は Web IDE の Jack エディタにファイルをまとめて読み込みます。

| 課題 | 読み込むファイル |
| --- | --- |
| Movement | `Movement/Main.jack`、`Movement/Movement.jack` |
| Board | `Board/Main.jack`、`Board/Board.jack`、`Movement/Movement.jack` |

左右矢印キーで移動、Q キーで終了します。画面表示とキー入力はブラウザで確認してください。

## AI エージェントでの利用

Codex や Claude Code には、編集する課題と検証コマンドを一緒に伝えると進めやすくなります。

> `seminar/lesson-1/Or/Or.hdl` の仕様と公式テストを確認し、このファイルだけ実装して。`npm run lesson -- 1 Or --isolated` を実行し、失敗したら最初の不一致を報告して。

担当者は `main` をスターターとして配布できます。解答を見るときは `solution/lesson-N` または `solution/all` に切り替えます。**ブランチを切り替える前に、作業中の変更を保存**してください。

公式配布物は [nand2tetris/projects](https://github.com/nand2tetris/projects) に由来します。[ライセンス](seminar/OFFICIAL-PROJECTS-LICENSE)と[開発手順](DEVELOPMENT.md)も参照してください。NAND 数・最大論理段数の計測器は未実装です。
