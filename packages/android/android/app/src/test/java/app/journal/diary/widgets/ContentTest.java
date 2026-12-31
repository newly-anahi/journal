package app.journal.diary.widgets;

import static org.junit.Assert.assertEquals;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.TimeZone;
import org.junit.Test;

public class ContentTest {

    private static final TimeZone ZONE = TimeZone.getTimeZone("UTC");
    private static final String TODAY = "2026-12-31";
    private static final long NOON = Days.millisAt(TODAY, 12 * 60, ZONE);

    private static Copy copy(String day) {
        Copy copy = new Copy();
        copy.day = day;
        copy.todos.add(new Copy.Row("Plants", null, false));
        copy.todos.add(new Copy.Row("Bank", "4:00 PM", false));
        copy.habits.add(new Copy.Row("Stretch", null, false));
        copy.habits.add(new Copy.Row("Read", null, false));
        return copy;
    }

    private static List<String> texts(Content.Widget widget, Copy copy, Content.Phone phone) {
        List<Copy.Own> own = copy == null ? new ArrayList<>() : copy.events;
        Agenda agenda = Agenda.at(NOON, ZONE, new ArrayList<>(), own);
        List<String> texts = new ArrayList<>();
        for (Line line : Content.of(widget, copy, agenda, phone, NOON, ZONE)) {
            texts.add(line.time == null ? line.text : line.text + " / " + line.time);
        }
        return texts;
    }

    @Test
    public void saysNeverOpenedAndLockedAndNothingElse() {
        Copy locked = new Copy();
        locked.locked = true;

        for (Content.Widget widget : Content.Widget.values()) {
            assertEquals(Arrays.asList(Content.NEVER_OPENED), texts(widget, null, Content.Phone.READ));
            assertEquals(Arrays.asList(Content.LOCKED), texts(widget, locked, Content.Phone.READ));
        }
    }

    @Test
    public void neverSaysNothingOnWhenTheCalendarWasNotRead() {
        Copy copy = copy(TODAY);

        assertEquals(Arrays.asList("Today", Content.NOTHING_ON), texts(Content.Widget.CALENDAR, copy, Content.Phone.READ));
        assertEquals(Arrays.asList("Today", Content.FAILED), texts(Content.Widget.CALENDAR, copy, Content.Phone.FAILED));
        assertEquals(
            Arrays.asList("Today", Content.NOT_ALLOWED),
            texts(Content.Widget.CALENDAR, copy, Content.Phone.NOT_ALLOWED)
        );
    }

    @Test
    public void anEarlierDaysCopyKeepsItsEventsAndNoRows() {
        Copy copy = copy("2026-12-30");
        copy.events.add(new Copy.Own(TODAY, "Dentist", 14 * 60, 15 * 60));

        assertEquals(
            Arrays.asList("Dentist / 2:00 PM", "Open the journal for today's todos and habits"),
            texts(Content.Widget.COMBINED, copy, Content.Phone.READ)
        );
        assertEquals(
            Arrays.asList("To do", "Open the journal for today's todos"),
            texts(Content.Widget.TODOS, copy, Content.Phone.READ)
        );
    }

    @Test
    public void saysWhenTheCopyNoLongerReachesTomorrow() {
        Copy copy = copy("2026-12-18");

        assertEquals(Arrays.asList("Today", Content.OLD_EVENTS), texts(Content.Widget.CALENDAR, copy, Content.Phone.READ));
    }

    @Test
    public void showsThreeRowsWithNothingHeldAndOnlyTheHeldOtherwise() {
        Copy copy = copy(TODAY);
        String none = Content.NOTHING_ON + " today or tomorrow";
        assertEquals(
            Arrays.asList(none, "Plants", "Bank / 4:00 PM", "Stretch"),
            texts(Content.Widget.COMBINED, copy, Content.Phone.READ)
        );

        copy.habits.set(1, new Copy.Row("Read", null, true));

        assertEquals(Arrays.asList(none, "Read"), texts(Content.Widget.COMBINED, copy, Content.Phone.READ));
        assertEquals(Arrays.asList("Habits", "Read", "Stretch"), texts(Content.Widget.HABITS, copy, Content.Phone.READ));
    }

    private static List<String> fitted(Copy copy, int room) {
        Agenda agenda = Agenda.at(NOON, ZONE, new ArrayList<>(), copy.events);
        List<Line> lines = Content.of(Content.Widget.COMBINED, copy, agenda, Content.Phone.READ, NOON, ZONE);
        List<String> texts = new ArrayList<>();
        for (Line line : Fit.lines(lines, room)) texts.add(line.text);
        return texts;
    }

    @Test
    public void rowsShownWithNothingHeldHaveNoMoreLine() {
        Copy copy = copy(TODAY);
        String none = Content.NOTHING_ON + " today or tomorrow";

        assertEquals(Arrays.asList(none, "Plants", "Bank"), fitted(copy, 3));
        assertEquals(Arrays.asList(none), fitted(copy, 1));
    }

    @Test
    public void countsEveryHeldRowLeftOut() {
        Copy copy = copy(TODAY);
        copy.todos.clear();
        for (int i = 1; i <= 8; i++) copy.todos.add(new Copy.Row("Held " + i, null, true));
        String none = Content.NOTHING_ON + " today or tomorrow";

        assertEquals(Arrays.asList(none, "Held 1", "and 7 more"), fitted(copy, 3));
    }
}
