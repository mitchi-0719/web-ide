# Project 9: High-Level Language

[公式 Project 9](https://www.nand2tetris.org/project09) は、Jack で自分のアプリやゲームを作る自由課題。このゼミでは落ち物ゲームの基礎を `Movement/` と `Board/` に分けて取り組む。`npm run lesson -- 9` は両方を検証する。

全ブランチの `Board/` には `Board.jack`・`Piece.jack`・`Game.jack`・`Main.jack` と共通の `Check.jack` がある。`main` と Project 8 以前の解答ブランチは、重要な関数を TODO にしたスターター。Project 9 以降の解答ブランチと `solution/all` はテトリスの完成版。`npm run lesson -- 9` は未完成なら `FAIL`、完成版なら `PASS` になる。

`npm run web` の Jack Compiler で `Project 9/Board` を選び、Compile → Run の順に押す。VM 画面でゲームが自動開始するので、キーボード入力を有効にする。完成版では←・→で移動、↑で回転、↓で加速、Space で即時落下、Q で終了。ソースは `seminar/` と自動同期する。

`official-examples/` は公式配布の Jack プログラムと API 資料。ゼミ用ゲーム課題の解答ではない。
