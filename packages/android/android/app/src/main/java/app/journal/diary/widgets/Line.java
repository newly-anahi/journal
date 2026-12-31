package app.journal.diary.widgets;

/** One line of a widget, and where a tap on it goes. No Android in it. */
final class Line {

    enum Kind {
        ROW,
        HELD,
        HEADER,
        NOTE,
        MORE
    }

    final Kind kind;
    final String text;
    /** Beside a row's text, or null. */
    final String time;
    final String place;
    /** The calendar's day, else null. */
    final String day;
    /** An event's, for its stripe, opaque. Null on every other line. */
    final Integer color;
    /** A taste of a longer list: shown if it fits, never counted as left out. */
    final boolean isSample;

    Line(Kind kind, String text, String time, String place, String day) {
        this(kind, text, time, place, day, null, false);
    }

    private Line(Kind kind, String text, String time, String place, String day, Integer color, boolean isSample) {
        this.kind = kind;
        this.text = text;
        this.time = time;
        this.place = place;
        this.day = day;
        this.color = color;
        this.isSample = isSample;
    }

    static Line event(String name, String time, String day, int color) {
        return new Line(Kind.ROW, name, time, WidgetTap.CALENDAR, day, color, false);
    }

    Line asSample() {
        return new Line(kind, text, time, place, day, color, true);
    }

    boolean isItem() {
        return kind == Kind.ROW || kind == Kind.HELD;
    }
}
