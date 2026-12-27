import { DateTime } from "luxon";
import { useRoute, useRouter } from "vue-router";

import { backStep } from "../phoneRoutes";

/** A Back with nothing open on top. False when the app should leave. */
export function usePhoneBack() {
  const route = useRoute();
  const router = useRouter();

  return (): boolean => {
    const date = [route.params.date].flat().at(0);
    const place = { name: route.name, date, from: route.query.from };
    const today = DateTime.now().toISODate();
    const hasBefore = Boolean(window.history.state?.back);

    const step = backStep(place, today, hasBefore);
    if (step === "background") return false;

    if (step === "previous") router.back();
    else if (step === "day") {
      router.replace({ name: "phone-day", params: { date } });
    } else if (step === "questions") {
      router.replace({ name: "phone-lists", query: { list: "questions" } });
    } else if (step === "habits") {
      router.replace({ name: "phone-lists", query: { list: "habits" } });
    } else if (step === "notes") {
      router.replace({ name: "phone-lists", query: { list: "notes" } });
    } else router.replace({ name: "phone-home" });
    return true;
  };
}
