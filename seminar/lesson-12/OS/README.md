# Project 12: Operating System

公式課題は Jack での OS クラス群の実装。詳細は [Project 12](https://www.nand2tetris.org/project12) を参照。

実装課題の `Math`、`String`、`Array`、`Output`、`Screen`、`Keyboard`、`Memory`、`Sys` は `seminar/lesson-12/` の各クラス名のフォルダにある。各 `.jack` は公式の未実装スターター。公式のテストプログラムや `.tst`・`.cmp` があるものは `fixtures/` に収録した。

このリポジトリの CLI では自作OSと組み込みOSの切り替えを含む公式テストの実行をまだ扱えない。`npm run lesson -- 12` は理由を示して `SKIP` と終了コード `1` を返す。
