package app.journal.diary.widgets;

import app.journal.diary.StoredCalendar;
import app.journal.diary.StoredEvent;
import java.text.Collator;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.IdentityHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * An event that several calendars hold is kept once: the page's `withoutCopies`
 * in `calendarEvents.ts`, which this has to agree with. No Android in it.
 */
final class Copies {

    private static final Pattern EDGES = Pattern.compile("^[\\s\\p{Z}\\uFEFF]+|[\\s\\p{Z}\\uFEFF]+$");

    private Copies() {}

    static String trimmed(String text) {
        return text == null ? "" : EDGES.matcher(text).replaceAll("");
    }

    /** Same title, all day or not, start and end. Two in one calendar both stay. */
    static List<StoredEvent> without(List<StoredEvent> events, List<StoredCalendar> calendars) {
        Map<String, List<StoredEvent>> groups = new HashMap<>();
        for (StoredEvent event : events) {
            String title = trimmed(event.title);
            // None for an untitled one.
            if (title.isEmpty()) continue;

            String key = event.allDay + " " + event.begin + " " + event.end + " " + title;
            List<StoredEvent> group = groups.get(key);
            if (group == null) {
                group = new ArrayList<>();
                groups.put(key, group);
            }
            group.add(event);
        }

        Map<StoredEvent, Boolean> dropped = new IdentityHashMap<>();
        for (List<StoredEvent> copies : groups.values()) {
            int kept = mostInOneCalendar(copies, calendars);
            List<StoredEvent> sorted = new ArrayList<>(copies);
            Collections.sort(sorted, Copies::compare);
            for (StoredEvent extra : sorted.subList(Math.min(kept, sorted.size()), sorted.size())) {
                dropped.put(extra, true);
            }
        }

        List<StoredEvent> result = new ArrayList<>();
        for (StoredEvent event : events) {
            if (!dropped.containsKey(event)) result.add(event);
        }
        return result;
    }

    private static boolean isBare(StoredEvent event) {
        return trimmed(event.location).isEmpty() && trimmed(event.description).isEmpty();
    }

    private static String nameOf(StoredEvent event) {
        return event.calendar == null ? "" : event.calendar;
    }

    // Which of two copies stays comes first.
    private static int compare(StoredEvent a, StoredEvent b) {
        int order = Boolean.compare(a.declined, b.declined);
        if (order == 0) order = Boolean.compare(isBare(a), isBare(b));
        if (order == 0) order = Collator.getInstance().compare(nameOf(a), nameOf(b));
        return order != 0 ? order : Long.compare(a.id, b.id);
    }

    // How many of the same events one calendar holds. Those shown under one name
    // can't be told apart, so each is taken to hold its share.
    private static int mostInOneCalendar(List<StoredEvent> copies, List<StoredCalendar> calendars) {
        Map<String, Integer> counts = new HashMap<>();
        for (StoredEvent copy : copies) {
            Integer count = counts.get(copy.calendar);
            counts.put(copy.calendar, count == null ? 1 : count + 1);
        }

        int most = 0;
        for (Map.Entry<String, Integer> entry : counts.entrySet()) {
            int named = 0;
            for (StoredCalendar calendar : calendars) {
                boolean isNamed = entry.getKey() != null && entry.getKey().equals(calendar.name);
                if (calendar.visible && (isNamed || entry.getKey() == calendar.name)) named++;
            }
            int shares = Math.max(1, named);
            most = Math.max(most, (entry.getValue() + shares - 1) / shares);
        }
        return most;
    }
}
