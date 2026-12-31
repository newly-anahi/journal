package app.journal.diary.widgets;

import app.journal.diary.StoredEvent;
import java.text.Collator;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TimeZone;

/**
 * What's still to come today, and what tomorrow and the days after hold: the
 * phone's events and the journal's own, picked by the clock. No Android in it.
 */
final class Agenda {

    static final class Item {

        final String name;
        final boolean allDay;
        /** Epoch ms, within its day. */
        final long start;
        final long end;
        /** Opaque. */
        final int color;

        Item(String name, boolean allDay, long start, long end, int color) {
            this.name = name;
            this.allDay = allDay;
            this.start = start;
            this.end = end;
            this.color = color;
        }
    }

    // The app's rose, for the journal's own.
    static final int OWN_COLOR = 0xffc87088;
    // The app's border color, for a phone's event with none.
    static final int NO_COLOR = 0xffd9b9bf;
    private static final long DAY_MILLIS = 24 * 60 * 60_000L;
    static final long REDRAW_MILLIS = 30 * 60_000L;
    // How many days after tomorrow the calendar looks.
    static final int LATER_DAYS = 5;

    /** All-day ones first, then by start. */
    final List<Item> today;
    final List<Item> tomorrow;

    /** The days after tomorrow that have something, by date. */
    final Map<String, List<Item>> later;

    private Agenda(List<Item> today, List<Item> tomorrow, Map<String, List<Item>> later) {
        this.today = today;
        this.tomorrow = tomorrow;
        this.later = later;
    }

    /** `phone` as the store gives it; `own` is the page's copy. */
    static Agenda at(long now, TimeZone zone, List<StoredEvent> phone, Copy own) {
        String day = Days.dayOf(now, zone);
        List<Item> today = new ArrayList<>();
        for (Item item : on(day, zone, phone, own.of(day))) {
            // One that's over goes.
            if (item.allDay || item.end > now) today.add(item);
        }

        String tomorrow = Days.plus(day, 1);

        Map<String, List<Item>> later = new LinkedHashMap<>();
        for (int i = 2; i < 2 + LATER_DAYS; i++) {
            String date = Days.plus(day, i);
            // Past the copy's last day the journal's own would be missing.
            if (own.of(date) == null) break;

            List<Item> items = on(date, zone, phone, own.of(date));
            if (!items.isEmpty()) later.put(date, items);
        }

        return new Agenda(today, on(tomorrow, zone, phone, own.of(tomorrow)), later);
    }

    /** When what shows next changes: a start, an end, midnight, or half an hour on. */
    long nextChange(long now, TimeZone zone) {
        long midnight = Days.startOf(Days.plus(Days.dayOf(now, zone), 1), zone);
        long next = Math.min(midnight, now + REDRAW_MILLIS);
        for (Item item : today) {
            if (item.allDay) continue;

            if (item.start > now) next = Math.min(next, item.start);
            if (item.end > now) next = Math.min(next, item.end);
        }
        return next;
    }

    private static List<Item> on(String day, TimeZone zone, List<StoredEvent> phone, Copy.Day own) {
        long dayStart = Days.startOf(day, zone);
        long dayEnd = Days.startOf(Days.plus(day, 1), zone);

        List<Item> allDay = new ArrayList<>();
        List<Item> timed = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (StoredEvent event : copiesOrdered(phone)) {
            if (event.declined) continue;

            String title = event.title == null ? "" : event.title.trim();
            // Several calendars can hold one event. Untitled ones all stay.
            String key = event.allDay + " " + event.begin + " " + event.end + " " + title;
            if (!title.isEmpty() && !seen.add(key)) continue;

            String name = title.isEmpty() ? "(No title)" : event.title;
            int color = event.color == null ? NO_COLOR : event.color | 0xff000000;
            if (event.allDay) {
                String first = Days.utcDayOf(event.begin);
                boolean isAfter = day.compareTo(first) > 0 && day.compareTo(Days.utcDayOf(event.end)) < 0;
                if (day.equals(first) || isAfter) allDay.add(new Item(name, true, event.begin, event.end, color));
                continue;
            }

            // One ending at midnight isn't on the next day, unless it starts there.
            boolean reachesIn = event.end > dayStart || event.begin >= dayStart;
            if (event.begin >= dayEnd || !reachesIn) continue;

            if (event.end - event.begin >= DAY_MILLIS) {
                allDay.add(new Item(name, true, event.begin, event.end, color));
            } else {
                long start = Math.max(event.begin, dayStart);
                timed.add(new Item(name, false, start, Math.min(event.end, dayEnd), color));
            }
        }
        sort(allDay);

        for (Copy.Own event : own == null ? new ArrayList<Copy.Own>() : own.events) {
            if (event.start < 0) {
                allDay.add(new Item(event.name, true, dayStart, dayEnd, OWN_COLOR));
            } else {
                long start = Days.millisAt(day, event.start, zone);
                long end = Days.millisAt(day, event.end, zone);
                timed.add(new Item(event.name, false, start, end, OWN_COLOR));
            }
        }
        sort(timed);

        allDay.addAll(timed);
        return allDay;
    }

    // Of an event's copies the app's pick comes first, so its color shows: the
    // order of `compareCopies` in `calendarEvents.ts`, declined ones aside.
    private static List<StoredEvent> copiesOrdered(List<StoredEvent> phone) {
        Collator names = Collator.getInstance();
        List<StoredEvent> ordered = new ArrayList<>(phone);
        Collections.sort(ordered, (a, b) -> {
            int order = Boolean.compare(isBare(a), isBare(b));
            if (order == 0) order = names.compare(textOf(a.calendar), textOf(b.calendar));
            return order != 0 ? order : Long.compare(a.id, b.id);
        });
        return ordered;
    }

    private static boolean isBare(StoredEvent event) {
        return textOf(event.location).trim().isEmpty() && textOf(event.description).trim().isEmpty();
    }

    private static String textOf(String value) {
        return value == null ? "" : value;
    }

    private static void sort(List<Item> items) {
        Collator names = Collator.getInstance();
        Collections.sort(items, (a, b) -> {
            int order = Long.compare(a.start, b.start);
            return order != 0 ? order : names.compare(a.name, b.name);
        });
    }
}
