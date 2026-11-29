load KeyPixel.asm,
compare-to KeyPixel.cmp,
output-list RAM[16384]%D2.6.2;
set RAM[16384] -1,
set RAM[24576] 0;
repeat 30 { ticktock; }
output;
set RAM[24576] 65;
repeat 30 { ticktock; }
output;
set RAM[24576] 0;
repeat 30 { ticktock; }
output;
