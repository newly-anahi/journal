/** A set's texts are one line each: a pasted line break becomes a space. */
export const oneLine = (text: string): string => {
  return text.replace(/[\r\n]+/g, " ");
};
