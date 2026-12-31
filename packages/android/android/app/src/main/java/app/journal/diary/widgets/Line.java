package app.journal.diary.widgets;

/** One line of a widget, and where a tap on it goes. No Android in it. */
final class Line {

    enum Kind {
        ROW,
        HELD,
        HEADER,
        NOTE,
        MORE,
        /** The one fact of a one column widget, large. */
        FIGURE
    }

    final Kind kind;
    final String text;
    /** A row's, beside or under its text, or null. */
    final String time;
    final String place;
    /** The calendar's day, else null. */
    final String day;
    /** An event's, for its stripe, opaque. Null on every other line. */
    final Integer color;
    /** A taste of a longer list: shown if it fits, never counted as left out. */
    final boolean isSample;
    /** A figure's large part, else null. */
    final String figure;
    /** The small word over an event's figure, or null. */
    final String word;

    Line(Kind kind, String text, String time, String place, String day) {
        this(kind, text, time, place, day, null, false, null, null);
    }

    private Line(
        Kind kind,
        String text,
        String time,
        String place,
        String day,
        Integer color,
        boolean isSample,
        String figure,
        String word
    ) {
        this.kind = kind;
        this.text = text;
        this.time = time;
        this.place = place;
        this.day = day;
        this.color = color;
        this.isSample = isSample;
        this.figure = figure;
        this.word = word;
    }

    static Line event(String name, String time, String day, int color) {
        return new Line(Kind.ROW, name, time, WidgetTap.CALENDAR, day, color, false, null, null);
    }

    /** `color` is an event's, for its stripe. */
    static Line figure(String figure, String word, String name, String place, String day, Integer color) {
        return new Line(Kind.FIGURE, name, null, place, day, color, false, figure, word);
    }

    Line asSample() {
        return new Line(kind, text, time, place, day, color, true, figure, word);
    }

    Line withoutTime() {
        return new Line(kind, text, null, place, day, color, isSample, figure, word);
    }

    boolean isItem() {
        return kind == Kind.ROW || kind == Kind.HELD;
    }
}
