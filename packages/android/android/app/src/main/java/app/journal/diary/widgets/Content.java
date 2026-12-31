package app.journal.diary.widgets;

import java.util.ArrayList;
import java.util.List;
import java.util.TimeZone;

/** The lines each widget shows, and each state's words. No Android in it. */
final class Content {

    enum Widget {
        COMBINED,
        TODOS,
        HABITS,
        CALENDAR
    }

    /** How the phone's calendar read went. */
    enum Phone {
        READ,
        NOT_ALLOWED,
        FAILED
    }

    static final String LOCKED = "Locked";
    static final String NEVER_OPENED = "Open the journal to set this up";
    static final String NOTHING_ON = "Nothing on";
    static final String NOT_ALLOWED = "Journal isn't allowed to read your calendar";
    static final String FAILED = "Couldn't read the phone's calendar";
    static final String OLD_EVENTS = "Open the journal for its own events";

    // Shown on the combined one when nothing is held.
    private static final int COMBINED_ROWS = 3;

    private Content() {}

    /** `agenda` holds the phone's events only as far as `phone` says they were read. */
    static List<Line> of(Widget widget, Copy copy, Agenda agenda, Phone phone, long now, TimeZone zone) {
        List<Line> lines = new ArrayList<>();
        if (copy == null) {
            lines.add(note(NEVER_OPENED, WidgetTap.TODAY, null));
            return lines;
        }
        if (copy.locked) {
            lines.add(note(LOCKED, WidgetTap.TODAY, null));
            return lines;
        }

        String today = Days.dayOf(now, zone);
        switch (widget) {
            case COMBINED:
                addNext(lines, copy, agenda, phone, today, zone);
                addPicked(lines, copy, today);
                break;
            case TODOS:
                lines.add(header("To do", WidgetTap.TODOS, null));
                if (copy.isOf(today)) {
                    addAll(lines, copy.todos, WidgetTap.TODOS, "No open todos");
                } else {
                    lines.add(note("Open the journal for today's todos", WidgetTap.TODOS, null));
                }
                break;
            case HABITS:
                lines.add(header("Habits", WidgetTap.HABITS, null));
                if (copy.isOf(today)) {
                    addAll(lines, copy.habits, WidgetTap.HABITS, "No habits left today");
                } else {
                    lines.add(note("Open the journal for today's habits", WidgetTap.HABITS, null));
                }
                break;
            case CALENDAR:
                addAgenda(lines, copy, agenda, phone, today, zone);
                break;
        }
        return lines;
    }

    private static Line header(String text, String place, String day) {
        return new Line(Line.Kind.HEADER, text, null, place, day);
    }

    private static Line note(String text, String place, String day) {
        return new Line(Line.Kind.NOTE, text, null, place, day);
    }

    private static Line row(Copy.Row row, String place) {
        Line.Kind kind = row.held ? Line.Kind.HELD : Line.Kind.ROW;
        return new Line(kind, row.name, row.time, place, null);
    }

    private static Line event(Agenda.Item item, String day, TimeZone zone, String before) {
        String time = item.allDay ? null : Days.timeOf(item.start, zone);
        if (before != null) time = time == null ? before : before + " " + time;
        return new Line(Line.Kind.ROW, item.name, time, WidgetTap.CALENDAR, day);
    }

    private static List<Copy.Row> heldFirst(List<Copy.Row> rows) {
        List<Copy.Row> ordered = new ArrayList<>();
        for (Copy.Row row : rows) {
            if (row.held) ordered.add(row);
        }
        for (Copy.Row row : rows) {
            if (!row.held) ordered.add(row);
        }
        return ordered;
    }

    private static void addAll(List<Line> lines, List<Copy.Row> rows, String place, String none) {
        if (rows.isEmpty()) lines.add(note(none, place, null));
        for (Copy.Row row : heldFirst(rows)) {
            lines.add(row(row, place));
        }
    }

    // The held todos and habits, else the first few open ones.
    private static void addPicked(List<Line> lines, Copy copy, String today) {
        if (!copy.isOf(today)) {
            lines.add(note("Open the journal for today's todos and habits", WidgetTap.TODAY, null));
            return;
        }

        List<Line> held = new ArrayList<>();
        List<Line> open = new ArrayList<>();
        for (Copy.Row row : copy.todos) {
            (row.held ? held : open).add(row(row, WidgetTap.TODOS));
        }
        for (Copy.Row row : copy.habits) {
            (row.held ? held : open).add(row(row, WidgetTap.HABITS));
        }

        if (!held.isEmpty()) lines.addAll(held);
        else if (open.isEmpty()) lines.add(note("Nothing left to do", WidgetTap.TODAY, null));
        else {
            for (Line line : open.subList(0, Math.min(COMBINED_ROWS, open.size()))) {
                lines.add(line.asSample());
            }
        }
    }

    // What keeps the list from being whole.
    private static boolean addProblems(List<Line> lines, Copy copy, Phone phone, String today) {
        if (phone == Phone.NOT_ALLOWED) lines.add(note(NOT_ALLOWED, WidgetTap.CALENDAR, today));
        if (phone == Phone.FAILED) lines.add(note(FAILED, WidgetTap.CALENDAR, today));
        boolean isOwnWhole = copy.covers(today) && copy.covers(Days.plus(today, 1));
        if (!isOwnWhole) lines.add(note(OLD_EVENTS, WidgetTap.TODAY, null));

        return phone == Phone.READ && isOwnWhole;
    }

    // The next timed one, today's or tomorrow's. With none today, an all-day one.
    private static void addNext(List<Line> lines, Copy copy, Agenda agenda, Phone phone, String today, TimeZone zone) {
        boolean isWhole = addProblems(lines, copy, phone, today);
        String tomorrow = Days.plus(today, 1);

        Agenda.Item next = first(agenda.today, false);
        if (next == null) next = first(agenda.today, true);
        if (next != null) {
            lines.add(event(next, today, zone, null));
            return;
        }

        next = first(agenda.tomorrow, false);
        if (next == null) next = first(agenda.tomorrow, true);
        if (next != null) lines.add(event(next, tomorrow, zone, "Tomorrow"));
        else if (isWhole) lines.add(note(NOTHING_ON + " today or tomorrow", WidgetTap.CALENDAR, today));
    }

    private static Agenda.Item first(List<Agenda.Item> items, boolean allDay) {
        for (Agenda.Item item : items) {
            if (item.allDay == allDay) return item;
        }
        return null;
    }

    private static void addAgenda(List<Line> lines, Copy copy, Agenda agenda, Phone phone, String today, TimeZone zone) {
        String tomorrow = Days.plus(today, 1);
        lines.add(header("Today", WidgetTap.CALENDAR, today));
        boolean isWhole = addProblems(lines, copy, phone, today);

        if (isWhole && agenda.today.isEmpty() && agenda.tomorrow.isEmpty()) {
            lines.add(note(NOTHING_ON, WidgetTap.CALENDAR, today));
            return;
        }

        if (isWhole && agenda.today.isEmpty()) lines.add(note("Nothing more today", WidgetTap.CALENDAR, today));
        for (Agenda.Item item : agenda.today) {
            lines.add(event(item, today, zone, null));
        }
        if (agenda.tomorrow.isEmpty()) return;

        lines.add(header("Tomorrow", WidgetTap.CALENDAR, tomorrow));
        for (Agenda.Item item : agenda.tomorrow) {
            lines.add(event(item, tomorrow, zone, null));
        }
    }
}
