# Project 11: Compiler II

公式課題は Jack を VM コードに変換するコンパイラの実装。詳細は [Project 11](https://www.nand2tetris.org/project11) を参照。

`JackCompiler.mjs` が実装課題。引数は Jack ファイルの入ったディレクトリと VM 出力先ディレクトリ。`fixtures/` に公式の Seven、ConvertToBin、Square、Average、Pong、ComplexArrays を収録した。公式配布物にこれらの期待VM出力はないため、実行結果を検証する CLI は未対応。`npm run lesson -- 11` は理由を示して `SKIP` と終了コード `1` を返す。
