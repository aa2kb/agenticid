import { createInterface } from "node:readline";
import { Writable } from "node:stream";

/** Swallows everything: readline would show the typed characters here. */
function createSink(): Writable {
  return new Writable({
    write: (_chunk, _encoding, done) => {
      done();
    },
  });
}

/** Asks for one line while hiding what is typed. Null when there is no terminal to ask. */
export async function askSecret(label: string): Promise<string | null> {
  const { stdin: input, stderr } = process;
  if (!input.isTTY) return null;
  stderr.write(label);
  const lines = createInterface({ input, output: createSink(), terminal: true });
  const answer = await new Promise<string>((resolve) => {
    lines.question("", resolve);
  });
  lines.close();
  stderr.write("\n");
  return answer;
}
