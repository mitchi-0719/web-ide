# Nand2Tetris ゼミの作業ガイド

- セットアップは Node.js 24.16.0 と `./check setup`。Javaやグローバルツールは不要。
- 参加者の作業対象は `seminar/lesson-*/*/` 内の HDL・ASM・Jack と Project 6〜11 の `.mjs` スターター。対象の仕様と公式テストを確認してから編集する。`fixtures/` と公式の期待値は変更しない。
- HDLの実装中は `./check And --isolated` で対象だけを検証する。同名の `.tst`・`.cmp` がない場合は、両方のパスを続けて渡す。終了コードと最初にずれた出力を確認する。
- Hack ASMは `./check cpu Add` で検証する。ROM用の機械語は `./check assemble Add` で生成する。
- 自作ComputerでASMを検証するときは `./check computer Add`。既定では `ComputerAdd.tst` と `ComputerAdd.cmp` を使う。
- `./check And` と `./check computer Add` は対象の課題フォルダ、同じ Project の別課題、番号の小さい Project の順で自作部品を優先する。`--integrated` を付けると依存部品の読み込み元も表示する。公式の期待値やシミュレータを変えて課題を合格させない。
- 一括検証の `./check lesson N` は公式 Project 番号（1〜12）を取る。既定では HDL の単体検証を行い、Project 5 の Computer は統合検証を行う。`FAIL` と必須ファイル欠落・検証器未対応による `SKIP` は終了コード1。課題だけを確認するには `./check lesson 1 Or`。Project 6〜8 は自作翻訳器の出力を公式入力・期待結果で検証し、Project 9 は Jack を VM で実行し、Project 10 は生成XMLを公式結果と比較する。Project 11・12 は課題スターターを収録済みだがCLI検証は未対応。対象一覧は `seminar/lessons.mjs` にある。
- 配布ツールを変更した場合は `./check verify`。個別課題の変更では対象の公式テストを実行する。追加の検証が必要なら独立したテストを作る。
- 上流のコードを変更するときは [DEVELOPMENT.md](DEVELOPMENT.md) に従う。フォーマット、型検査、テストはnpmスクリプト経由で実行し、生成済みの `build/`・`dist/` は直接編集しない。
