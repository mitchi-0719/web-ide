# Nand2Tetris ゼミの作業ガイド

- セットアップは Node.js 24.16.0 と `npm run setup`。Javaやグローバルツールは不要。
- 人がブラウザで課題を編集するときは `npm run web` でローカルサーバーを起動する。`/web-ide/chip` の HDL、`/web-ide/asm` の ASM、`/web-ide/compiler` の Jack は `seminar/` の実ファイルと自動同期する。Mac・Windows・WSL で同じ npm コマンドを使う。公開版と `.mjs` は同期しない。
- 参加者の作業対象は `seminar/lesson-*/*/` 内の HDL・ASM・Jack と Project 6〜11 の `.mjs` スターター。対象の仕様と公式テストを確認してから編集する。`fixtures/` と公式の期待値は変更しない。
- HDLの実装中は `npm run hdl -- And --isolated` で対象だけを検証する。同名の `.tst`・`.cmp` がない場合は、両方のパスを続けて渡す。終了コードと最初にずれた出力を確認する。
- Hack ASMは `npm run cpu -- Add` で検証する。ROM用の機械語は `npm run assemble -- Add` で生成する。
- 自作ComputerでASMを検証するときは `npm run computer -- Add`。既定では `ComputerAdd.tst` と `ComputerAdd.cmp` を使う。
- `npm run hdl -- And` と `npm run computer -- Add` は対象の課題フォルダ、同じ Project の別課題、番号の小さい Project の順で自作部品を優先する。`--integrated` を付けると依存部品の読み込み元も表示する。公式の期待値やシミュレータを変えて課題を合格させない。
- 一括検証の `npm run lesson -- N` は公式 Project 番号（1〜12）を取る。既定では HDL の単体検証を行い、Project 5 の Computer は統合検証を行う。`FAIL` と必須ファイル欠落による `SKIP` は終了コード1。課題だけを確認するには `npm run lesson -- 1 Or`。Project 6〜8 は自作翻訳器の出力を公式入力・期待結果で検証し、Project 9 は Jack を VM で実行し、Project 10 は生成XMLを公式結果と比較する。Project 11 は VM 出力を構文・実行検証し、Project 12 は自作 OS を統合実行する。対象一覧は `seminar/lessons.mjs` にある。
- 配布ツールを変更した場合は `npm run verify`。個別課題の変更では対象の公式テストを実行する。追加の検証が必要なら独立したテストを作る。
- Project 1・2 の組合せ HDL を比較するときは `npm run analyze -- Xor`。既定は対象以外を固定 NAND 参照回路に展開し、`--integrated` は手元の依存 HDL を使う。`--path` でクリティカルパスの全ゲートを表示する。計測値は機能テストの代わりにならない。
- Web 画面と CLI を併用するときも、AI は `seminar/` のファイルを直接編集し、`npm run lesson -- N 課題名` で検証する。Project 9/Board は Jack Compiler で選ぶだけで、そのブランチにある Board 課題の Jack と Movement を開く。同時編集の競合ではディスク上の `seminar/` が優先され、ブラウザの未保存編集は破棄される。
- 上流のコードを変更するときは [DEVELOPMENT.md](DEVELOPMENT.md) に従う。フォーマット、型検査、テストはnpmスクリプト経由で実行し、生成済みの `build/`・`dist/` は直接編集しない。
- このリポジトリで新しく作るコミットのメッセージは日本語にする。`solution/lesson-N` 間で共通ツールを更新しても、受講生が実装する HDL・ASM・Jack・`.mjs` は各ブランチの進度を保つ。
- Project 1〜9をつないだ実行は `npm run game:build`、自作HDL上での有限なゲーム検証は `npm run game:verify`。対話実行は `npm run game` → `http://127.0.0.1:5174`。受講生のProject 6・8の変換器と自作CPU等を使い、配布Jackコンパイラ・OSを利用する。mainの未実装課題を完成させて起動を通さない。
