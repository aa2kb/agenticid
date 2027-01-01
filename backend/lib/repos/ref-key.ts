/** The key of an agent, person or team in the answer of `namesOf`. */
export const refKey = (ref: { type: string; id: string }): string => `${ref.type}:${ref.id}`;
