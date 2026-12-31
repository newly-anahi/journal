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
    /** A taste of a longer list: shown if it fits, never counted as left out. */
    final boolean isSample;

    Line(Kind kind, String text, String time, String place, String day) {
        this(kind, text, time, place, day, false);
    }

    private Line(Kind kind, String text, String time, String place, String day, boolean isSample) {
        this.kind = kind;
        this.text = text;
        this.time = time;
        this.place = place;
        this.day = day;
        this.isSample = isSample;
    }

    Line asSample() {
        return new Line(kind, text, time, place, day, true);
    }

    boolean isItem() {
        return kind == Kind.ROW || kind == Kind.HELD;
    }
}
