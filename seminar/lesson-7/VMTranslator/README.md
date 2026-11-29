# Project 7: VM I

公式課題はスタック演算とメモリアクセスを Hack アセンブリへ変換する VM 変換器の実装。詳細は [Project 7](https://www.nand2tetris.org/project07) を参照。

`VMTranslator.mjs` が実装課題。引数は入力 `.vm` と出力 `.asm` のパス。`fixtures/` に公式の5プログラム、CPU用 `.tst`・`.cmp`、VM用 `.tst` を収録した。`npm run lesson -- 7` は翻訳結果を CPU シミュレータで実行し、公式 `.cmp` と比較する。個別には `npm run lesson -- 7 SimpleAdd`。
