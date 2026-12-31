package app.journal.diary.widgets;

import static org.junit.Assert.assertEquals;

import app.journal.diary.StoredEvent;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.TimeZone;
import org.junit.Test;

public class AgendaTest {

    private static final TimeZone ZONE = TimeZone.getTimeZone("America/New_York");
    private static final String TODAY = "2026-12-31";
    private static final String TOMORROW = "2027-01-01";

    private static long at(String day, int hour, int minute) {
        return Days.millisAt(day, hour * 60 + minute, ZONE);
    }

    private static StoredEvent event(String title, long begin, long end) {
        StoredEvent event = new StoredEvent();
        event.title = title;
        event.begin = begin;
        event.end = end;
        return event;
    }

    private static StoredEvent allDay(String title, String first, String afterLast) {
        TimeZone utc = TimeZone.getTimeZone("UTC");
        StoredEvent event = event(title, Days.startOf(first, utc), Days.startOf(afterLast, utc));
        event.allDay = true;
        return event;
    }

    private static Copy.Day day(String date, Copy.Own... events) {
        Copy.Day day = new Copy.Day(date);
        day.events.addAll(Arrays.asList(events));
        return day;
    }

    private static List<String> names(List<Agenda.Item> items) {
        List<String> names = new ArrayList<>();
        for (Agenda.Item item : items) names.add(item.name);
        return names;
    }

    @Test
    public void dropsWhatIsOverAndDeclined() {
        StoredEvent declined = event("Declined", at(TODAY, 15, 0), at(TODAY, 16, 0));
        declined.declined = true;
        List<StoredEvent> phone = Arrays.asList(
            event("Over", at(TODAY, 9, 0), at(TODAY, 10, 0)),
            event("On now", at(TODAY, 11, 0), at(TODAY, 13, 0)),
            declined
        );

        Agenda agenda = Agenda.at(at(TODAY, 12, 0), ZONE, phone, new Copy());

        assertEquals(Arrays.asList("On now"), names(agenda.today));
    }

    @Test
    public void putsAllDayOnesOnTheirDaysInAnyZone() {
        List<StoredEvent> phone = Arrays.asList(
            allDay("Today only", TODAY, TOMORROW),
            allDay("Both days", "2026-12-30", "2027-01-02"),
            allDay("Yesterday", "2026-12-30", TODAY)
        );

        Agenda agenda = Agenda.at(at(TODAY, 23, 0), ZONE, phone, new Copy());

        assertEquals(Arrays.asList("Both days", "Today only"), names(agenda.today));
        assertEquals(Arrays.asList("Both days"), names(agenda.tomorrow));
    }

    @Test
    public void mergesTheJournalsByClockAllDayFirst() {
        Copy own = new Copy();
        own.days.add(
            day(
                TODAY,
                new Copy.Own("Early", 8 * 60, 9 * 60),
                new Copy.Own("Late", 18 * 60, 19 * 60),
                new Copy.Own("Holiday", -1, -1)
            )
        );
        own.days.add(day(TOMORROW, new Copy.Own("Next year", 10 * 60, 11 * 60)));
        own.days.add(day("2027-01-02", new Copy.Own("Too far", 10 * 60, 11 * 60)));
        List<StoredEvent> phone = Arrays.asList(event("Lunch", at(TODAY, 12, 0), at(TODAY, 13, 0)));

        Agenda agenda = Agenda.at(at(TODAY, 9, 0), ZONE, phone, own);

        assertEquals(Arrays.asList("Holiday", "Lunch", "Late"), names(agenda.today));
        assertEquals(Arrays.asList("Next year"), names(agenda.tomorrow));
    }

    @Test
    public void showsOneEventOnceTheDeclinedCopyOutFirst() {
        StoredEvent declined = event("Dentist", at(TODAY, 14, 0), at(TODAY, 15, 0));
        declined.declined = true;
        List<StoredEvent> phone = Arrays.asList(
            declined,
            event("Dentist ", at(TODAY, 14, 0), at(TODAY, 15, 0)),
            event("Dentist", at(TODAY, 14, 0), at(TODAY, 15, 0)),
            event("Dentist", at(TODAY, 16, 0), at(TODAY, 17, 0)),
            event("", at(TODAY, 18, 0), at(TODAY, 19, 0)),
            event(null, at(TODAY, 18, 0), at(TODAY, 19, 0))
        );

        Agenda agenda = Agenda.at(at(TODAY, 12, 0), ZONE, phone, new Copy());

        assertEquals(Arrays.asList("Dentist ", "Dentist", "(No title)", "(No title)"), names(agenda.today));
    }

    @Test
    public void takesTheColorOfTheCopyTheAppKeeps() {
        StoredEvent bare = event("Dentist", at(TODAY, 14, 0), at(TODAY, 15, 0));
        bare.color = 0x111111;
        StoredEvent placed = event("Dentist", at(TODAY, 14, 0), at(TODAY, 15, 0));
        placed.color = 0x222222;
        placed.location = "Main St";

        Agenda agenda = Agenda.at(at(TODAY, 12, 0), ZONE, Arrays.asList(bare, placed), new Copy());

        assertEquals(1, agenda.today.size());
        assertEquals(0xff222222, agenda.today.get(0).color);
    }

    @Test
    public void changesAtAStart() {
        List<StoredEvent> phone = Arrays.asList(event("Soon", at(TODAY, 12, 10), at(TODAY, 13, 0)));

        Agenda agenda = Agenda.at(at(TODAY, 12, 0), ZONE, phone, new Copy());

        assertEquals(at(TODAY, 12, 10), agenda.nextChange(at(TODAY, 12, 0), ZONE));
    }

    @Test
    public void changesAtAnEndMidnightOrHalfAnHourOn() {
        List<StoredEvent> phone = Arrays.asList(event("Short", at(TODAY, 12, 0), at(TODAY, 12, 10)));

        Agenda busy = Agenda.at(at(TODAY, 12, 0), ZONE, phone, new Copy());
        Agenda free = Agenda.at(at(TODAY, 13, 0), ZONE, phone, new Copy());

        assertEquals(at(TODAY, 12, 10), busy.nextChange(at(TODAY, 12, 0), ZONE));
        assertEquals(at(TODAY, 13, 30), free.nextChange(at(TODAY, 13, 0), ZONE));
        assertEquals(at(TOMORROW, 0, 0), free.nextChange(at(TODAY, 23, 45), ZONE));
    }
}
