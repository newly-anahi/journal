package app.journal.diary.widgets;

import java.util.ArrayList;
import java.util.List;

/** What the page wrote for the widgets. No Android in it. */
final class Copy {

    /** A todo or a habit still open on `day`, in Today's order. */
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

    /** One of the journal's own things on a day. */
    static final class Own {

        final String day;
        final String name;
        /** Minutes on the clock, -1 for all day. */
        final int start;
        final int end;

        Own(String day, String name, int start, int end) {
            this.day = day;
            this.name = name;
            this.start = start;
            this.end = end;
        }
    }

    /** How many days of the journal's own things the page writes. */
    static final int DAYS_AHEAD = 14;

    /** Lock or a lost session: there is nothing else then. */
    boolean locked;
    /** The day the todos and habits are of. */
    String day;
    final List<Row> todos = new ArrayList<>();
    final List<Row> habits = new ArrayList<>();
    final List<Own> events = new ArrayList<>();

    /** Whether the todos and habits are today's. */
    boolean isOf(String today) {
        return today.equals(day);
    }

    /** Whether the journal's own things of `date` are in it. */
    boolean covers(String date) {
        return date.compareTo(day) >= 0 && date.compareTo(Days.plus(day, DAYS_AHEAD - 1)) <= 0;
    }
}
