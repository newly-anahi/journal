import {
  hasInjectionContext,
  inject,
  ref,
  watch,
  type InjectionKey,
  type Ref,
} from "vue";

/** What the page a component is in says of itself. */
export type Page = {
  /** False while it stands by, out of sight but for a swipe. */
  arrived: Readonly<Ref<boolean>>;
  /** Its name in words, when it was made to be swiped to. */
  name: string | null;
  /** Its content shows. */
  setIn: () => void;
};

export const pageKey: InjectionKey<Page> = Symbol("phonePage");

// Outside every page, like the layout's own parts.
const outside: Page = { arrived: ref(true), name: null, setIn: () => {} };

export const usePage = (): Page => {
  return hasInjectionContext() ? inject(pageKey, outside) : outside;
};

/** Whether the page is the one shown. */
export const useArrived = () => usePage().arrived;

/**
 * Returns a function that runs `load` unless `loaded`: now, or as the page
 * arrives, going by `loaded` then.
 */
export function useLoadOnArrival() {
  const arrived = useArrived();

  return (loaded: Ref<boolean>, load: () => unknown): void => {
    const loadMissing = () => {
      if (!loaded.value) load();
    };
    if (arrived.value) {
      loadMissing();
      return;
    }

    const stop = watch(arrived, (isHere) => {
      if (!isHere) return;

      stop();
      loadMissing();
    });
  };
}
