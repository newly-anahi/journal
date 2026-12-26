/** A text that is one line: a pasted line break becomes a space. */
export const oneLine = (text: string): string => {
  return text.replace(/[\r\n]+/g, " ");
};
