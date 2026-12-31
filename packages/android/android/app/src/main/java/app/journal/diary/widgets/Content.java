package app.journal.diary.widgets;

import app.journal.diary.StoredCalendar;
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
    static final String NO_GOOGLE = "No Google calendar on this phone";
    static final String ALL_HIDDEN = "Every Google calendar is hidden on this phone";

    private static final String GOOGLE_ACCOUNT_TYPE = "com.google";

    // Shown on the combined one when nothing is held.
    private static final int COMBINED_ROWS = 3;

    private Content() {}

    /** The page's `missingCalendars` in `calendarEvents.ts`, in its words. */
    static List<String> missingCalendars(List<StoredCalendar> calendars) {
        List<StoredCalendar> google = new ArrayList<>();
        List<StoredCalendar> shown = new ArrayList<>();
        for (StoredCalendar calendar : calendars) {
            if (!GOOGLE_ACCOUNT_TYPE.equals(calendar.accountType)) continue;

            google.add(calendar);
            if (calendar.visible) shown.add(calendar);
        }

        List<String> missing = new ArrayList<>();
        if (google.isEmpty()) missing.add(NO_GOOGLE);
        else if (shown.isEmpty()) missing.add(ALL_HIDDEN);
        for (StoredCalendar calendar : shown) {
            String name = calendar.name == null ? "A Google calendar" : calendar.name;
            if (!calendar.synced) missing.add(name + " isn't synced to this phone");
        }
        return missing;
    }

    /** `agenda` holds the phone's events only as far as `phone` and `missing` say. */
    static List<Line> of(
        Widget widget,
        Copy copy,
        Agenda agenda,
        Phone phone,
        List<String> missing,
        long now,
        TimeZone zone
    ) {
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
        Copy.Day day = copy.of(today);
        // In each heading: a late redraw can't pass for today's.
        String date = Days.shortOf(today);
        switch (widget) {
            case COMBINED:
                boolean isWhole = addProblems(lines, copy, phone, missing, today);
                lines.add(header(date, WidgetTap.TODAY, null));
                addNext(lines, agenda, isWhole, now, today, zone);
                addPicked(lines, day);
                break;
            case TODOS:
                lines.add(header("To do \u00b7 " + date, WidgetTap.TODOS, null));
                if (day != null) {
                    addAll(lines, day.todos, WidgetTap.TODOS, "No open todos");
                } else {
                    lines.add(note("Open the journal for today's todos", WidgetTap.TODOS, null));
                }
                break;
            case HABITS:
                lines.add(header("Habits \u00b7 " + date, WidgetTap.HABITS, null));
                if (day != null) {
                    addAll(lines, day.habits, WidgetTap.HABITS, "No habits left today");
                } else {
                    lines.add(note("Open the journal for today's habits", WidgetTap.HABITS, null));
                }
                break;
            case CALENDAR:
                boolean isAllRead = addProblems(lines, copy, phone, missing, today);
                lines.add(header("Today \u00b7 " + date, WidgetTap.CALENDAR, today));
                addAgenda(lines, agenda, isAllRead, today, zone);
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
    private static void addPicked(List<Line> lines, Copy.Day day) {
        if (day == null) {
            lines.add(note("Open the journal for today's todos and habits", WidgetTap.TODAY, null));
            return;
        }

        List<Line> held = new ArrayList<>();
        List<Line> open = new ArrayList<>();
        for (Copy.Row row : day.todos) {
            (row.held ? held : open).add(row(row, WidgetTap.TODOS));
        }
        for (Copy.Row row : day.habits) {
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

    // What keeps the list from being whole. Added first, never cut.
    private static boolean addProblems(List<Line> lines, Copy copy, Phone phone, List<String> missing, String today) {
        if (phone == Phone.NOT_ALLOWED) lines.add(note(NOT_ALLOWED, WidgetTap.CALENDAR, today));
        if (phone == Phone.FAILED) lines.add(note(FAILED, WidgetTap.CALENDAR, today));
        for (String each : missing) {
            lines.add(note(each, WidgetTap.CALENDAR, today));
        }
        boolean isOwnWhole = copy.of(today) != null && copy.of(Days.plus(today, 1)) != null;
        if (!isOwnWhole) lines.add(note(OLD_EVENTS, WidgetTap.TODAY, null));

        return phone == Phone.READ && missing.isEmpty() && isOwnWhole;
    }

    // An event going on, with how long it goes.
    private static Line ongoing(Agenda.Item item, String today, TimeZone zone) {
        // Cut at midnight, so its real end isn't known here.
        boolean goesOn = item.end >= Days.startOf(Days.plus(today, 1), zone);
        String until = "Until " + (goesOn ? "tomorrow" : Days.timeOf(item.end, zone));

        return new Line(Line.Kind.ROW, item.name, until, WidgetTap.CALENDAR, today);
    }

    // Next to start, else on now, else all day, else tomorrow's.
    private static void addNext(List<Line> lines, Agenda agenda, boolean isWhole, long now, String today, TimeZone zone) {
        for (Agenda.Item item : agenda.today) {
            if (!item.allDay && item.start > now) {
                lines.add(event(item, today, zone, "Next"));
                return;
            }
        }
        // All that's left of today's timed ones has started.
        Agenda.Item on = first(agenda.today, false);
        if (on != null) {
            lines.add(ongoing(on, today, zone));
            return;
        }
        Agenda.Item allDay = first(agenda.today, true);
        if (allDay != null) {
            lines.add(event(allDay, today, zone, "Today"));
            return;
        }

        Agenda.Item next = first(agenda.tomorrow, false);
        if (next == null) next = first(agenda.tomorrow, true);
        if (next != null) lines.add(event(next, Days.plus(today, 1), zone, "Tomorrow"));
        else if (isWhole) lines.add(note(NOTHING_ON + " today or tomorrow", WidgetTap.CALENDAR, today));
    }

    private static Agenda.Item first(List<Agenda.Item> items, boolean allDay) {
        for (Agenda.Item item : items) {
            if (item.allDay == allDay) return item;
        }
        return null;
    }

    private static void addAgenda(List<Line> lines, Agenda agenda, boolean isWhole, String today, TimeZone zone) {
        String tomorrow = Days.plus(today, 1);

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
