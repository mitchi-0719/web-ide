// KBD (RAM[24576]) を繰り返し読む。
// キー入力があれば SCREEN (RAM[16384]) に 1、なければ 0 を書く。
// 画面の左上1ピクセルの点灯と消灯を繰り返す。
(LOOP)
@KBD
D=M
@BLACK
D;JNE
@SCREEN
M=0
@LOOP
0;JMP
(BLACK)
@SCREEN
M=1
@LOOP
0;JMP
