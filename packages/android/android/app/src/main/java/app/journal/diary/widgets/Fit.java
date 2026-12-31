package app.journal.diary.widgets;

import java.util.ArrayList;
import java.util.List;

/**
 * As many lines as the height holds, then "and N more". Heights are in dp. No
 * Android in it.
 */
final class Fit {

    // What a line takes around its text: its padding, and a box's gap under it.
    private static final int PLAIN = 4;
    private static final int BOXED = 9;

    private Fit() {}

    /** What a line takes at the phone's text size. Its layout's least height agrees. */
    static int heightOf(Line line, float fontScale, boolean isBeside) {
        switch (line.kind) {
            case HEADER:
            case MORE:
                return tall(22, 16, PLAIN, fontScale);
            case NOTE:
                return tall(34, 30, PLAIN, fontScale);
            default:
                // A time beside its name takes no height of its own.
                boolean isUnder = line.time != null && !isBeside;
                return isUnder ? tall(44, 35, BOXED, fontScale) : tall(30, 19, BOXED, fontScale);
        }
    }

    /** The lines shown in `room`, the last saying how many rows are left out. One at least. */
    static List<Line> lines(List<Line> given, int room, float fontScale, boolean isBeside) {
        // Samples come last, and only as many as fit, never ending on a header.
        int size = given.size();
        while (size > 1 && given.get(size - 1).isSample) {
            boolean isHeader = given.get(size - 1).kind == Line.Kind.HEADER;
            if (!isHeader && fitting(given.subList(0, size), room, fontScale, isBeside) == size) break;

            size--;
        }
        List<Line> all = given.subList(0, size);
        if (fitting(all, room, fontScale, isBeside) == all.size()) return all;

        int more = tall(22, 16, PLAIN, fontScale);
        int shown = Math.max(1, fitting(all, room - more, fontScale, isBeside));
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
        boolean hasSpace = fitting(fitted, room - more, fontScale, isBeside) == fitted.size();
        if (left > 0 && hasSpace) {
            String place = isOnePlace ? first.place : WidgetTap.TODAY;
            String day = isOnePlace ? first.day : null;
            fitted.add(new Line(Line.Kind.MORE, "and " + left + " more", null, place, day));
        }
        return fitted;
    }

    // Never under the text, and rounded up: a line cut in half looks broken.
    private static int tall(int least, int text, int around, float fontScale) {
        return Math.max(least, (int) Math.ceil(text * fontScale) + around);
    }

    // How many lines from the first `room` holds.
    private static int fitting(List<Line> lines, int room, float fontScale, boolean isBeside) {
        int taken = 0;
        int count = 0;
        for (Line line : lines) {
            taken += heightOf(line, fontScale, isBeside);
            if (taken > room) break;
            count++;
        }
        return count;
    }
}
