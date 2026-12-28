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

/** Returns a function that runs `run` now, or once the page has arrived. */
export function useWhenArrived() {
  const arrived = useArrived();

  return (run: () => unknown): void => {
    if (arrived.value) {
      run();
      return;
    }

    const stop = watch(arrived, (isHere) => {
      if (!isHere) return;

      stop();
      run();
    });
  };
}
