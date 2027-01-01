const SHORTEST_ENDING = 4;
const SHORTEST_PLURAL = 3;

/** A crude stem: enough that "bills" finds "bill" and "paying" finds "pay". */
export function stem(word: string): string {
  if (word.length > SHORTEST_ENDING) return word.replace(/(ing|ed|es|s)$/, "");
  return word.length > SHORTEST_PLURAL ? word.replace(/s$/, "") : word;
}
