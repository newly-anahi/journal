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
