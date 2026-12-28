import { ref } from "vue";

/** What a request with no response fails with. */
export const UNREACHABLE_MESSAGE = "Can't reach your journal";

// Whether the last request to the server got no response at all.
export const unreachable = ref(false);

export const markReachable = (): void => {
  unreachable.value = false;
};

export const markUnreachable = (): void => {
  unreachable.value = true;
};

// ============= Requests out =============

// Long enough for a screen to start its next request.
const QUIET_MS = 50;

let requestsOut = 0;

export const countRequest = async <T>(request: Promise<T>): Promise<T> => {
  requestsOut += 1;
  try {
    return await request;
  } finally {
    requestsOut -= 1;
  }
};

/** Resolves at the first 50ms check that finds no request out. */
export const whenQuiet = async (): Promise<void> => {
  do {
    await new Promise((resolve) => setTimeout(resolve, QUIET_MS));
  } while (requestsOut > 0);
};
