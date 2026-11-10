import { isCiphertext } from "@journal/common";
import { z } from "zod";

/**
 * A value the client encrypted. Free-text columns accept nothing else, so a
 * buggy client can never write plaintext.
 */
export const ciphertext = z
  .string()
  .refine(isCiphertext, "Must be client-side ciphertext");
