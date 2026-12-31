package app.journal.diary.widgets;

import app.journal.diary.StoredCalendar;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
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
    static final String NOT_ALLOWED = "Calendar not allowed";
    static final String FAILED = "Couldn't read the phone's calendar";
    static final String OLD_EVENTS = "Open the journal for its own events";
    static final String NO_GOOGLE = "No Google calendar on this phone";
    static final String ALL_HIDDEN = "Google calendars are hidden";

    private static final String GOOGLE_ACCOUNT_TYPE = "com.google";

    // Shown on the combined one when nothing is held.
    private static final int COMBINED_ROWS = 3;

    private Content() {}

    /** The page's `missingCalendars` in `calendarEvents.ts`, in shorter words. */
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
            if (!calendar.synced) missing.add(name + " isn't synced");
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
        TimeZone zone,
        Step step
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
        switch (widget) {
            case COMBINED:
                // One row is the buttons alone.
                if (step == Step.ONE_ROW) break;

                boolean isWhole = addProblems(lines, copy, phone, missing, today);
                addNext(lines, agenda, isWhole, now, today, zone);
                addPicked(lines, day);
                break;
            case TODOS:
                if (step == Step.LIST) lines.add(header("To do", WidgetTap.TODOS, null));
                if (day == null) {
                    lines.add(note("Open the journal for today's todos", WidgetTap.TODOS, null));
                } else if (step == Step.ONE_COLUMN) {
                    lines.add(count(day.todos, "to do", WidgetTap.TODOS));
                } else {
                    addAll(lines, day.todos, WidgetTap.TODOS, "No open todos");
                }
                break;
            case HABITS:
                if (step == Step.LIST) lines.add(header("Habits", WidgetTap.HABITS, null));
                if (day == null) {
                    lines.add(note("Open the journal for today's habits", WidgetTap.HABITS, null));
                } else if (step == Step.ONE_COLUMN) {
                    String left = day.habits.size() == 1 ? "habit left" : "habits left";
                    lines.add(count(day.habits, left, WidgetTap.HABITS));
                } else {
                    addAll(lines, day.habits, WidgetTap.HABITS, "No habits left today");
                }
                break;
            case CALENDAR:
                boolean isAllRead = addProblems(lines, copy, phone, missing, today);
                if (step == Step.LIST) {
                    // Its date stays: a late redraw can't pass yesterday's events off.
                    lines.add(header("Today, " + Days.shortOf(today), WidgetTap.CALENDAR, today));
                    addAgenda(lines, agenda, isAllRead, today, zone);
                } else if (step == Step.ONE_ROW) {
                    addNext(lines, agenda, isAllRead, now, today, zone);
                } else if (isAllRead) {
                    lines.add(nextFigure(agenda, now, today, zone));
                } else {
                    // Room for one thing: what's wrong comes first.
                    return lines.subList(0, 1);
                }
                break;
        }
        return step == Step.ONE_ROW ? withoutTodoTimes(lines) : lines;
    }

    /** For where there's no room beside a todo's name: under is for events alone. */
    static List<Line> withoutTodoTimes(List<Line> lines) {
        List<Line> without = new ArrayList<>();
        for (Line line : lines) {
            without.add(WidgetTap.TODOS.equals(line.place) ? line.withoutTime() : line);
        }
        return without;
    }

    private static Line count(List<Copy.Row> rows, String label, String place) {
        return Line.figure(String.valueOf(rows.size()), null, label, place, null, null);
    }

    private static Line header(String text, String place, String day) {
        return new Line(Line.Kind.HEADER, text, null, place, day);
    }

    private static Line note(String text, String place, String day) {
        return new Line(Line.Kind.NOTE, text, null, place, day);
    }

    private static Line row(Copy.Row row, String place) {
        Line.Kind kind = row.held ? Line.Kind.HELD : Line.Kind.ROW;
        // A habit's time is noise here.
        String time = WidgetTap.HABITS.equals(place) ? null : row.time;
        return new Line(kind, row.name, time, place, null);
    }

    private static Line event(Agenda.Item item, String day, TimeZone zone) {
        String time = item.allDay ? null : Days.timeOf(item.start, zone);
        return Line.event(item.name, time, day, item.color);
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

    // The event that matters now, and the words for when.
    private static final class Next {

        final Agenda.Item item;
        final String word;
        // Null for all day.
        final String time;
        final String day;

        Next(Agenda.Item item, String word, String time, String day) {
            this.item = item;
            this.word = word;
            this.time = time;
            this.day = day;
        }
    }

    // Next to start, else on now, else all day, else tomorrow's. Null for none.
    private static Next next(Agenda agenda, long now, String today, TimeZone zone) {
        for (Agenda.Item item : agenda.today) {
            if (!item.allDay && item.start > now) {
                return new Next(item, "Next", Days.timeOf(item.start, zone), today);
            }
        }
        // All that's left of today's timed ones has started.
        Agenda.Item on = first(agenda.today, false);
        if (on != null) {
            // Cut at midnight, so its real end isn't known here.
            boolean goesOn = on.end >= Days.startOf(Days.plus(today, 1), zone);
            String until = goesOn ? "tomorrow" : Days.timeOf(on.end, zone);
            return new Next(on, "Until", until, today);
        }
        Agenda.Item allDay = first(agenda.today, true);
        if (allDay != null) return new Next(allDay, "Today", null, today);

        Agenda.Item later = first(agenda.tomorrow, false);
        if (later == null) later = first(agenda.tomorrow, true);
        if (later == null) return null;

        String time = later.allDay ? null : Days.timeOf(later.start, zone);
        return new Next(later, "Tomorrow", time, Days.plus(today, 1));
    }

    private static void addNext(List<Line> lines, Agenda agenda, boolean isWhole, long now, String today, TimeZone zone) {
        Next next = next(agenda, now, today, zone);
        if (next != null) {
            String time = next.time == null ? next.word : next.word + " " + next.time;
            lines.add(Line.event(next.item.name, time, next.day, next.item.color));
        } else if (isWhole) {
            lines.add(note(NOTHING_ON + " today or tomorrow", WidgetTap.CALENDAR, today));
        }
    }

    // Its time large. All day, the word is all there is to say when.
    private static Line nextFigure(Agenda agenda, long now, String today, TimeZone zone) {
        Next next = next(agenda, now, today, zone);
        if (next == null) return note(NOTHING_ON, WidgetTap.CALENDAR, today);

        String figure = next.time == null ? next.word : next.time;
        String word = next.time == null ? null : next.word;
        return Line.figure(figure, word, next.item.name, WidgetTap.CALENDAR, next.day, next.item.color);
    }

    private static Agenda.Item first(List<Agenda.Item> items, boolean allDay) {
        for (Agenda.Item item : items) {
            if (item.allDay == allDay) return item;
        }
        return null;
    }

    private static void addAgenda(List<Line> lines, Agenda agenda, boolean isWhole, String today, TimeZone zone) {
        String tomorrow = Days.plus(today, 1);

        boolean isFree = isWhole && agenda.today.isEmpty() && agenda.tomorrow.isEmpty();
        if (isFree) {
            String free = agenda.later.isEmpty() ? NOTHING_ON : NOTHING_ON + " today or tomorrow";
            lines.add(note(free, WidgetTap.CALENDAR, today));
        } else if (isWhole && agenda.today.isEmpty()) {
            lines.add(note("Nothing more today", WidgetTap.CALENDAR, today));
        }
        for (Agenda.Item item : agenda.today) {
            lines.add(event(item, today, zone));
        }
        if (!agenda.tomorrow.isEmpty()) {
            lines.add(header("Tomorrow", WidgetTap.CALENDAR, tomorrow));
            for (Agenda.Item item : agenda.tomorrow) {
                lines.add(event(item, tomorrow, zone));
            }
        }
        addLater(lines, agenda, zone);
    }

    // Extras: each shows only where there is room left.
    private static void addLater(List<Line> lines, Agenda agenda, TimeZone zone) {
        for (Map.Entry<String, List<Agenda.Item>> each : agenda.later.entrySet()) {
            String day = each.getKey();
            lines.add(header(Days.shortOf(day), WidgetTap.CALENDAR, day).asSample());
            for (Agenda.Item item : each.getValue()) {
                lines.add(event(item, day, zone).asSample());
            }
        }
    }
}
