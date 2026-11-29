// This file is part of www.nand2tetris.org
// and the book "The Elements of Computing Systems"
// by Nisan and Schocken, MIT Press.
// File name: projects/4/Fill.asm

// Runs an infinite loop that listens to the keyboard input. 
// When a key is pressed (any key), the program blackens the screen,
// i.e. writes "black" in every pixel. When no key is pressed, 
// the screen should be cleared.

(POLL)
@KBD
D=M
@WHITE
D;JEQ
@COLOR
M=-1
@DRAW
0;JMP
(WHITE)
@COLOR
M=0
(DRAW)
@SCREEN
D=A
@ADDRESS
M=D
(PIXEL)
@COLOR
D=M
@ADDRESS
A=M
M=D
@ADDRESS
M=M+1
D=M
@KBD
D=A-D
@PIXEL
D;JGT
@POLL
0;JMP
