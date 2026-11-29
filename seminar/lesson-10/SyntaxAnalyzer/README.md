# Project 10: Compiler I

公式課題は Jack の字句解析器と構文解析器の実装。詳細は [Project 10](https://www.nand2tetris.org/project10) を参照。

`SyntaxAnalyzer.mjs` が実装課題。`tokens input.jack output.xml` で字句列を、`parse input.jack output.xml` で構文木を出力する。`fixtures/` に公式の ArrayTest、ExpressionLessSquare、Square と期待XMLを収録した。`npm run lesson -- 10` は両方のXMLを比較する。個別には `npm run lesson -- 10 ArrayTest`。
