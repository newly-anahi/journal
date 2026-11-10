import { ref } from "vue";

// Keep in sync with $phone-max-width in styles/_responsive.scss.
const PHONE_MEDIA_QUERY = "(max-width: 699px)";

// Module-level singleton, same as useTheme: one listener for the whole app.
const query = window.matchMedia(PHONE_MEDIA_QUERY);
const isPhone = ref(query.matches);

query.addEventListener("change", (event) => {
  isPhone.value = event.matches;
});

/** True below the phone breakpoint. For markup that must differ; use CSS otherwise. */
export function useIsPhone() {
  return isPhone;
}
