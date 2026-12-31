package app.journal.diary.widgets;

import java.util.List;

/**
 * How much a widget of a size shows, and where its times stand. Sizes are in dp.
 * No Android in it.
 */
enum Step {
    /** One column: the one fact it's for. Never the combined one. */
    ONE_COLUMN(4),
    /** One row: rows with no heading. The combined one's buttons alone. */
    ONE_ROW(4),
    /** Headings and rows. */
    LIST(10);

    /** Above and below the lines. */
    final int padding;

    Step(int padding) {
        this.padding = padding;
    }

    // Under these there's no second column, or no second row.
    private static final int TWO_COLUMNS = 110;
    private static final int TWO_ROWS = 110;
    // A name's least room beside a time, at the usual text size.
    private static final int NAME = 110;
    // About one letter of a time, at 12sp.
    private static final int LETTER = 7;
    // The most a row has at its sides, an event's, and the gap before a time.
    private static final int SIDES = 18;
    private static final int GAP = 6;

    static Step of(Content.Widget widget, int width, int height) {
        if (widget != Content.Widget.COMBINED && width < TWO_COLUMNS) return ONE_COLUMN;

        return height < TWO_ROWS ? ONE_ROW : LIST;
    }

    /** Whether every time of `lines`, `width` dp wide, stands beside its name. */
    static boolean isBeside(List<Line> lines, int width, float fontScale) {
        int longest = 0;
        for (Line line : lines) {
            if (line.time != null) longest = Math.max(longest, line.time.length());
        }
        return width - SIDES - GAP >= (NAME + LETTER * longest) * fontScale;
    }
}
