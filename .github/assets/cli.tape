# Run vhs .github/assets/cli.tape at the repository root. Offline.
Output .github/assets/cli.gif
Set Shell "bash"
Set Width 1160
Set Height 380
Set Padding 28
Set FontSize 18
Set Theme "Dracula"
Set Framerate 15
Set TypingSpeed 42ms
Hide
Type "export PS1='\e[96m❯\e[0m '; alias agenticid='node public/agenticid.mjs'; clear"
Enter
Sleep 800ms
Show
Type "agenticid help | head -1"
Enter
Sleep 950ms
Type "agenticid drive list --help | head -3"
Enter
Sleep 2s
Ctrl+L
Type "agenticid search --help | head -8"
Enter
Sleep 4s
