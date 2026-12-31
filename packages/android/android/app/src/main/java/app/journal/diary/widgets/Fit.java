package app.journal.diary.widgets;

import java.util.ArrayList;
import java.util.List;

/**
 * As many lines as the height holds, then "and N more". Heights are in dp. No
 * Android in it.
 */
final class Fit {

    // With less room than this for lines, the first heading goes.
    private static final int SMALL = 100;

    private Fit() {}

    /** What a line takes at the phone's text size. Its layout's least height agrees. */
    static int heightOf(Line line, float fontScale) {
        switch (line.kind) {
            case HEADER:
            case MORE:
                return tall(22, 16, fontScale);
            case NOTE:
                return tall(34, 30, fontScale);
            default:
                return line.time == null ? tall(28, 19, fontScale) : tall(39, 35, fontScale);
        }
    }

    /** The lines shown in `room`, the last saying how many rows are left out. One at least. */
    static List<Line> lines(List<Line> given, int room, float fontScale) {
        List<Line> kept = new ArrayList<>(given);
        if (room < SMALL) dropFirstHeading(kept);
        // Samples come last, and only as many as fit.
        int size = kept.size();
        while (size > 1 && kept.get(size - 1).isSample && fitting(kept.subList(0, size), room, fontScale) < size) {
            size--;
        }
        List<Line> all = kept.subList(0, size);
        if (fitting(all, room, fontScale) == all.size()) return all;

        int more = tall(22, 16, fontScale);
        int shown = Math.max(1, fitting(all, room - more, fontScale));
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
        boolean hasSpace = fitting(fitted, room - more, fontScale) == fitted.size();
        if (left > 0 && hasSpace) {
            String place = isOnePlace ? first.place : WidgetTap.TODAY;
            String day = isOnePlace ? first.day : null;
            fitted.add(new Line(Line.Kind.MORE, "and " + left + " more", null, place, day));
        }
        return fitted;
    }

    // Never under the text, and rounded up: a line cut in half looks broken.
    private static int tall(int least, int text, float fontScale) {
        return Math.max(least, (int) Math.ceil(text * fontScale) + 4);
    }

    // How many lines from the first `room` holds.
    private static int fitting(List<Line> lines, int room, float fontScale) {
        int taken = 0;
        int count = 0;
        for (Line line : lines) {
            taken += heightOf(line, fontScale);
            if (taken > room) break;
            count++;
        }
        return count;
    }

    // One under rows stays: it says whose the next rows are.
    private static void dropFirstHeading(List<Line> lines) {
        for (int i = 0; i < lines.size(); i++) {
            if (lines.get(i).isItem()) return;
            if (lines.get(i).kind == Line.Kind.HEADER) {
                lines.remove(i);
                return;
            }
        }
    }
}
