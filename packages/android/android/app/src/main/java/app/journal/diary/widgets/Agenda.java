package app.journal.diary.widgets;

import app.journal.diary.StoredEvent;
import java.text.Collator;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.TimeZone;

/**
 * What's still to come today, and what tomorrow holds: the phone's events and
 * the journal's own, picked by the clock. No Android in it.
 */
final class Agenda {

    static final class Item {

        final String name;
        final boolean allDay;
        /** Epoch ms, within its day. */
        final long start;
        final long end;

        Item(String name, boolean allDay, long start, long end) {
            this.name = name;
            this.allDay = allDay;
            this.start = start;
            this.end = end;
        }
    }

    private static final long DAY_MILLIS = 24 * 60 * 60_000L;
    static final long REDRAW_MILLIS = 30 * 60_000L;

    /** All-day ones first, then by start. */
    final List<Item> today;
    final List<Item> tomorrow;

    private Agenda(List<Item> today, List<Item> tomorrow) {
        this.today = today;
        this.tomorrow = tomorrow;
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

        return new Agenda(today, on(tomorrow, zone, phone, own.of(tomorrow)));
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
        for (StoredEvent event : phone) {
            if (event.declined) continue;

            String title = event.title == null ? "" : event.title.trim();
            // Several calendars can hold one event. Untitled ones all stay.
            String key = event.allDay + " " + event.begin + " " + event.end + " " + title;
            if (!title.isEmpty() && !seen.add(key)) continue;

            String name = title.isEmpty() ? "(No title)" : event.title;
            if (event.allDay) {
                String first = Days.utcDayOf(event.begin);
                boolean isAfter = day.compareTo(first) > 0 && day.compareTo(Days.utcDayOf(event.end)) < 0;
                if (day.equals(first) || isAfter) allDay.add(new Item(name, true, event.begin, event.end));
                continue;
            }

            // One ending at midnight isn't on the next day, unless it starts there.
            boolean reachesIn = event.end > dayStart || event.begin >= dayStart;
            if (event.begin >= dayEnd || !reachesIn) continue;

            if (event.end - event.begin >= DAY_MILLIS) {
                allDay.add(new Item(name, true, event.begin, event.end));
            } else {
                long start = Math.max(event.begin, dayStart);
                timed.add(new Item(name, false, start, Math.min(event.end, dayEnd)));
            }
        }
        sort(allDay);

        for (Copy.Own event : own == null ? new ArrayList<Copy.Own>() : own.events) {
            if (event.start < 0) {
                allDay.add(new Item(event.name, true, dayStart, dayEnd));
            } else {
                long start = Days.millisAt(day, event.start, zone);
                timed.add(new Item(event.name, false, start, Days.millisAt(day, event.end, zone)));
            }
        }
        sort(timed);

        allDay.addAll(timed);
        return allDay;
    }

    private static void sort(List<Item> items) {
        Collator names = Collator.getInstance();
        Collections.sort(items, (a, b) -> {
            int order = Long.compare(a.start, b.start);
            return order != 0 ? order : names.compare(a.name, b.name);
        });
    }
}
