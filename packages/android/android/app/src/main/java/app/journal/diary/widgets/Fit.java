package app.journal.diary.widgets;

import java.util.ArrayList;
import java.util.List;

/** As many lines as the height holds, then "and N more". No Android in it. */
final class Fit {

    private Fit() {}

    /** How many lines `height` holds under `chrome`, one at least. All in dp. */
    static int room(int height, int chrome, int line) {
        return Math.max(1, (height - chrome) / line);
    }

    /** The lines shown in `room`, the last saying how many rows are left out. */
    static List<Line> lines(List<Line> given, int room) {
        // Samples come last, and only as many as fit.
        int size = given.size();
        while (size > room && given.get(size - 1).isSample) size--;
        List<Line> all = given.subList(0, size);
        if (all.size() <= room) return all;

        int shown = Math.max(1, room - 1);
        // A header with nothing under it says nothing.
        while (shown > 1 && all.get(shown - 1).kind == Line.Kind.HEADER) shown--;

        List<Line> fitted = new ArrayList<>(all.subList(0, shown));
        List<Line> rest = all.subList(shown, all.size());
        int left = 0;
        Line first = null;
        boolean isOnePlace = true;
        for (Line line : rest) {
            if (!line.isItem()) continue;

            left++;
            if (first == null) first = line;
            else if (!first.place.equals(line.place)) isOnePlace = false;
        }
        if (left > 0 && room > 1) {
            String place = isOnePlace ? first.place : WidgetTap.TODAY;
            String day = isOnePlace ? first.day : null;
            fitted.add(new Line(Line.Kind.MORE, "and " + left + " more", null, place, day));
        }
        return fitted;
    }
}
