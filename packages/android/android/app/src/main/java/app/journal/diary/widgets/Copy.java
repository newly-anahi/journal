package app.journal.diary.widgets;

import java.util.ArrayList;
import java.util.List;

/** What the page wrote for the widgets. No Android in it. */
final class Copy {

    /** A todo or a habit still open on its day, in Today's order. */
    static final class Row {

        final String name;
        /** As the page worded it, or null. */
        final String time;
        final boolean held;

        Row(String name, String time, boolean held) {
            this.name = name;
            this.time = time;
            this.held = held;
        }
    }

    /** One of the journal's own things on its day. */
    static final class Own {

        final String name;
        /** Minutes on the clock, -1 for all day. */
        final int start;
        final int end;

        Own(String name, int start, int end) {
            this.name = name;
            this.start = start;
            this.end = end;
        }
    }

    /** What one day holds. Only the day of writing has rows held. */
    static final class Day {

        final String day;
        final List<Row> todos = new ArrayList<>();
        final List<Row> habits = new ArrayList<>();
        final List<Own> events = new ArrayList<>();

        Day(String day) {
            this.day = day;
        }
    }

    /** Lock or a lost session: there is nothing else then. */
    boolean locked;
    final List<Day> days = new ArrayList<>();

    /** Null for a day the page didn't write. */
    Day of(String date) {
        for (Day day : days) {
            if (day.day.equals(date)) return day;
        }
        return null;
    }
}
