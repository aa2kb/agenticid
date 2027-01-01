/** The program itself: runs the command line in the real terminal. */
import { runCommandLine } from "./main";
import { openTerminal } from "./terminal/open-terminal";

process.exitCode = await runCommandLine(process.argv.slice(2), openTerminal(process));
