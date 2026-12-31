package app.journal.diary.widgets;

import static org.junit.Assert.assertEquals;

import app.journal.diary.StoredCalendar;
import app.journal.diary.StoredEvent;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import org.junit.Test;

public class CopiesTest {

    private static StoredEvent event(long id, String title, String calendar) {
        StoredEvent event = new StoredEvent();
        event.id = id;
        event.title = title;
        event.calendar = calendar;
        event.begin = 1000;
        event.end = 2000;
        return event;
    }

    private static StoredCalendar calendar(String name) {
        StoredCalendar calendar = new StoredCalendar();
        calendar.name = name;
        calendar.visible = true;
        return calendar;
    }

    private static List<Long> ids(List<StoredEvent> events) {
        List<Long> ids = new ArrayList<>();
        for (StoredEvent event : events) ids.add(event.id);
        return ids;
    }

    @Test
    public void keepsOneOfTwoCalendarsTheOneNotDeclinedAndNotBare() {
        StoredEvent declined = event(1, "Dentist", "A");
        declined.declined = true;
        StoredEvent bare = event(2, "Dentist ", "B");
        StoredEvent full = event(3, "Dentist", "C");
        full.location = "Main St";

        List<StoredEvent> kept = Copies.without(Arrays.asList(declined, bare, full), new ArrayList<>());

        assertEquals(Arrays.asList(3L), ids(kept));
    }

    @Test
    public void keepsTwoFromOneCalendarAndUntitledOnes() {
        List<StoredEvent> events = Arrays.asList(
            event(1, "Gym", "A"),
            event(2, "Gym", "A"),
            event(3, "Gym", "B"),
            event(4, "", "A"),
            event(5, null, "B")
        );

        List<StoredEvent> kept = Copies.without(events, Arrays.asList(calendar("A"), calendar("B")));

        assertEquals(Arrays.asList(1L, 2L, 4L, 5L), ids(kept));
    }

    @Test
    public void sharesBetweenCalendarsOfOneName() {
        List<StoredEvent> events = Arrays.asList(event(1, "Gym", "A"), event(2, "Gym", "A"));

        List<StoredEvent> kept = Copies.without(events, Arrays.asList(calendar("A"), calendar("A")));

        assertEquals(Arrays.asList(1L), ids(kept));
    }
}
