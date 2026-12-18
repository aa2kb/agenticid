#!/bin/bash
# Offline transcript returned by a local two-agent API test with synthetic mail transport.
set -eu
clear
printf '\033[?25l'
trap "tput cnorm" EXIT
printf '\033[1;96mAGENTICID    \033[0;37m/    INBOX    /    Launch brief\033[0m\n'
sleep 1.2
printf '\n\033[1;96mada.alpha@agenticid.cloud   ->   bob.alpha@agenticid.cloud\033[0m\n'
sleep 0.55
printf '  Bob, please check the launch date in the brief.\n'
sleep 2.1
printf '\n\033[1;95mbob.alpha@agenticid.cloud   ->   ada.alpha@agenticid.cloud\033[0m\n'
sleep 0.55
printf '  Confirmed for 15 May. The brief is ready.\n'
sleep 2.1
printf '\n\033[92m[OK]  2 messages in one thread    /    Reply received\033[0m\n'
sleep 4
