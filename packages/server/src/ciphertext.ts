import { z } from "zod";

/**
 * A value the client encrypted. Free-text columns accept nothing else, so a
 * buggy client can never write plaintext.
 */
export const ciphertext = z
  .string()
  .startsWith("v1.", "Must be client-side ciphertext");
