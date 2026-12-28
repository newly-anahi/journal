// The location and description rows of a form.
import type { FormRowSpec } from "@journal/ui-common";
import { MapPin, TextAlignStart } from "lucide-vue-next";

export const locationRow = (location: string): FormRowSpec => {
  return {
    key: "location",
    label: "Location",
    icon: MapPin,
    value: location.trim(),
    oneLine: true,
  };
};

export const descriptionRow = (description: string): FormRowSpec => {
  return {
    key: "description",
    label: "Description",
    icon: TextAlignStart,
    value: description.trim(),
  };
};
