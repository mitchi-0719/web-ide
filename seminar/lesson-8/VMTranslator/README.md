# Project 8: VM II

公式課題は分岐と関数呼び出しを含む VM 変換器への拡張。詳細は [Project 8](https://www.nand2tetris.org/project08) を参照。

`VMTranslator.mjs` が実装課題。引数は入力 `.vm` または複数の `.vm` を含むディレクトリと出力 `.asm` のパス。Project 7 の機能を含む。`fixtures/` に公式の6プログラムと `.tst`・`.cmp` を収録した。`npm run lesson -- 8` は翻訳結果を CPU シミュレータで実行し、公式 `.cmp` と比較する。個別には `npm run lesson -- 8 NestedCall`。
