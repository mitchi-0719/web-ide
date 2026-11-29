# Project 6: Assembler

公式課題は Hack アセンブリを機械語へ変換するアセンブラの実装。詳細は [Project 6](https://www.nand2tetris.org/project06) を参照。

`Assembler.mjs` が実装課題。引数は入力 `.asm` と出力 `.hack` のパス。`fixtures/` に公式の Add、Max、Rect、Pong と、記号を数値に置き換えた `MaxL`・`RectL`・`PongL` を収録した。`npm run lesson -- 6` は7入力を変換し、配布ツールのアセンブラが生成する機械語と比較する。個別には `npm run lesson -- 6 MaxL`。

`npm run assemble -- Add` は教材に組み込まれたアセンブラを使うので、この課題の検証にはならない。
