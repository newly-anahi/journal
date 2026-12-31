package app.journal.diary.widgets;

import static org.junit.Assert.assertEquals;

import app.journal.diary.StoredCalendar;
import app.journal.diary.StoredEvent;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.TimeZone;
import org.junit.Test;

public class ContentTest {

    private static final TimeZone ZONE = TimeZone.getTimeZone("UTC");
    private static final String TODAY = "2026-12-31";
    private static final long NOON = Days.millisAt(TODAY, 12 * 60, ZONE);
    private static final String CALENDAR_HEADING = "Today, Thu 31";

    private static final long HOUR = 60 * 60_000L;

    // Two days written: `first` and the one after.
    private static Copy copy(String first) {
        Copy copy = new Copy();
        Copy.Day day = new Copy.Day(first);
        day.todos.add(new Copy.Row("Plants", null, false));
        day.todos.add(new Copy.Row("Bank", "4:00 PM", false));
        day.habits.add(new Copy.Row("Stretch", null, false));
        day.habits.add(new Copy.Row("Read", null, false));
        copy.days.add(day);
        Copy.Day next = new Copy.Day(Days.plus(first, 1));
        next.todos.add(new Copy.Row("Mail", null, false));
        next.habits.add(new Copy.Row("Walk", null, false));
        copy.days.add(next);
        return copy;
    }

    private static List<Line> lines(Content.Widget widget, Copy copy, Content.Phone phone, List<String> missing, long now) {
        return lines(widget, copy, phone, missing, now, Step.LIST);
    }

    private static List<Line> lines(
        Content.Widget widget,
        Copy copy,
        Content.Phone phone,
        List<String> missing,
        long now,
        Step step
    ) {
        Agenda agenda = Agenda.at(now, ZONE, new ArrayList<>(), copy == null ? new Copy() : copy);
        return Content.of(widget, copy, agenda, phone, missing, now, ZONE, step);
    }

    private static List<String> texts(Content.Widget widget, Copy copy, Content.Phone phone) {
        return texts(lines(widget, copy, phone, new ArrayList<>(), NOON));
    }

    private static List<String> texts(List<Line> lines) {
        List<String> texts = new ArrayList<>();
        for (Line line : lines) {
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

        assertEquals(Arrays.asList(CALENDAR_HEADING, Content.NOTHING_ON), texts(Content.Widget.CALENDAR, copy, Content.Phone.READ));
        assertEquals(Arrays.asList(Content.FAILED, CALENDAR_HEADING), texts(Content.Widget.CALENDAR, copy, Content.Phone.FAILED));
        assertEquals(
            Arrays.asList(Content.NOT_ALLOWED, CALENDAR_HEADING),
            texts(Content.Widget.CALENDAR, copy, Content.Phone.NOT_ALLOWED)
        );
    }

    @Test
    public void showsEachDaysOwnRowsUntilTheLastDayWritten() {
        Copy copy = copy(TODAY);
        List<String> none = new ArrayList<>();

        assertEquals(
            Arrays.asList("To do", "Mail"),
            texts(lines(Content.Widget.TODOS, copy, Content.Phone.READ, none, NOON + 24 * HOUR))
        );
        assertEquals(
            Arrays.asList(Content.OLD_EVENTS, "Mail", "Walk"),
            texts(lines(Content.Widget.COMBINED, copy, Content.Phone.READ, none, NOON + 24 * HOUR))
        );
        assertEquals(
            Arrays.asList("Habits", "Open the journal for today's habits"),
            texts(lines(Content.Widget.HABITS, copy, Content.Phone.READ, none, NOON + 48 * HOUR))
        );
    }

    @Test
    public void saysTheNextEventThenTheOneOnThenAnAllDayOne() {
        Copy copy = copy(TODAY);
        List<Copy.Own> events = copy.days.get(0).events;
        events.add(new Copy.Own("Holiday", -1, -1));
        events.add(new Copy.Own("Work", 9 * 60, 17 * 60));
        events.add(new Copy.Own("Dentist", 14 * 60, 15 * 60));
        copy.days.get(1).events.add(new Copy.Own("Lunch", 12 * 60, 13 * 60));

        assertEquals("Dentist / Next 2:00 PM", second(copy, NOON));
        assertEquals("Work / Until 5:00 PM", second(copy, NOON + 2 * HOUR));
        assertEquals("Holiday / Today", second(copy, NOON + 6 * HOUR));
        events.clear();
        assertEquals("Lunch / Tomorrow 12:00 PM", second(copy, NOON));
    }

    @Test
    public void saysAnEventIntoTomorrowDoesntEndToday() {
        Copy copy = copy(TODAY);
        copy.days.get(0).events.add(new Copy.Own("Night shift", 9 * 60, 24 * 60));

        assertEquals("Night shift / Until tomorrow", second(copy, NOON + 2 * HOUR));
    }

    // The combined one's first line.
    private static String second(Copy copy, long now) {
        return texts(lines(Content.Widget.COMBINED, copy, Content.Phone.READ, new ArrayList<>(), now)).get(0);
    }

    @Test
    public void putsTheDateInTheCalendarsHeadingAlone() {
        Copy copy = copy(TODAY);

        assertEquals("To do", texts(Content.Widget.TODOS, copy, Content.Phone.READ).get(0));
        assertEquals("Habits", texts(Content.Widget.HABITS, copy, Content.Phone.READ).get(0));
        assertEquals(CALENDAR_HEADING, texts(Content.Widget.CALENDAR, copy, Content.Phone.READ).get(0));
    }

    private static StoredCalendar google(String name, boolean visible, boolean synced) {
        StoredCalendar calendar = new StoredCalendar();
        calendar.name = name;
        calendar.accountType = "com.google";
        calendar.visible = visible;
        calendar.synced = synced;
        return calendar;
    }

    @Test
    public void neverSaysNothingOnWithoutGooglesCalendar() {
        assertEquals(Arrays.asList(Content.NO_GOOGLE), Content.missingCalendars(new ArrayList<>()));
        assertEquals(
            Arrays.asList(Content.ALL_HIDDEN),
            Content.missingCalendars(Arrays.asList(google("Home", false, true)))
        );
        List<String> unsynced = Content.missingCalendars(Arrays.asList(google("Home", true, false)));
        assertEquals(Arrays.asList("Home isn't synced"), unsynced);
        assertEquals(new ArrayList<>(), Content.missingCalendars(Arrays.asList(google("Home", true, true))));

        Copy copy = copy(TODAY);
        assertEquals(
            Arrays.asList(unsynced.get(0), CALENDAR_HEADING),
            texts(lines(Content.Widget.CALENDAR, copy, Content.Phone.READ, unsynced, NOON))
        );
        assertEquals(
            Arrays.asList(unsynced.get(0), "Plants", "Bank / 4:00 PM", "Stretch"),
            texts(lines(Content.Widget.COMBINED, copy, Content.Phone.READ, unsynced, NOON))
        );
    }

    @Test
    public void neverCutsTheLineSayingTheCalendarWasNotRead() {
        Copy copy = copy(TODAY);
        copy.days.get(0).events.add(new Copy.Own("Dentist", 14 * 60, 15 * 60));
        List<Line> all = lines(Content.Widget.CALENDAR, copy, Content.Phone.FAILED, new ArrayList<>(), NOON);

        assertEquals(Arrays.asList(Content.FAILED), texts(Fit.lines(all, 34, 1f, false)));
        assertEquals(Arrays.asList(Content.FAILED, CALENDAR_HEADING, "Dentist / 2:00 PM"), texts(Fit.lines(all, 100, 1f, false)));
    }

    @Test
    public void showsThreeRowsWithNothingHeldAndOnlyTheHeldOtherwise() {
        Copy copy = copy(TODAY);
        String none = Content.NOTHING_ON + " today or tomorrow";
        assertEquals(
            Arrays.asList(none, "Plants", "Bank / 4:00 PM", "Stretch"),
            texts(Content.Widget.COMBINED, copy, Content.Phone.READ)
        );

        copy.days.get(0).habits.set(1, new Copy.Row("Read", null, true));

        assertEquals(Arrays.asList(none, "Read"), texts(Content.Widget.COMBINED, copy, Content.Phone.READ));
        assertEquals(Arrays.asList("Habits", "Read", "Stretch"), texts(Content.Widget.HABITS, copy, Content.Phone.READ));
    }

    private static List<String> fitted(Copy copy, int room) {
        List<Line> all = lines(Content.Widget.COMBINED, copy, Content.Phone.READ, new ArrayList<>(), NOON);
        return texts(Fit.lines(all, room, 1f, false));
    }

    @Test
    public void rowsShownWithNothingHeldHaveNoMoreLine() {
        Copy copy = copy(TODAY);
        String none = Content.NOTHING_ON + " today or tomorrow";

        // The note takes 34, a name 30, one with a time 44.
        assertEquals(Arrays.asList(none, "Plants", "Bank / 4:00 PM"), fitted(copy, 108));
        assertEquals(Arrays.asList(none, "Plants"), fitted(copy, 64));
        assertEquals(Arrays.asList(none), fitted(copy, 34));
    }

    @Test
    public void countsEveryHeldRowLeftOut() {
        Copy copy = copy(TODAY);
        List<Copy.Row> todos = copy.days.get(0).todos;
        todos.clear();
        for (int i = 1; i <= 8; i++) todos.add(new Copy.Row("Held " + i, null, true));
        String none = Content.NOTHING_ON + " today or tomorrow";

        assertEquals(Arrays.asList(none, "Held 1", "and 7 more"), fitted(copy, 86));
    }

    @Test
    public void givesNoHabitATime() {
        Copy copy = copy(TODAY);
        copy.days.get(0).habits.set(0, new Copy.Row("Stretch", "9:00 PM", false));

        assertEquals(Arrays.asList("Habits", "Stretch", "Read"), texts(Content.Widget.HABITS, copy, Content.Phone.READ));
        String none = Content.NOTHING_ON + " today or tomorrow";
        assertEquals(
            Arrays.asList(none, "Plants", "Bank / 4:00 PM", "Stretch"),
            texts(Content.Widget.COMBINED, copy, Content.Phone.READ)
        );
    }

    // Days written from today on, each after tomorrow with no event yet.
    private static Copy days(int count) {
        Copy copy = copy(TODAY);
        for (int i = 2; i < count; i++) copy.days.add(new Copy.Day(Days.plus(TODAY, i)));
        return copy;
    }

    private static void on(Copy copy, int day, String name) {
        copy.days.get(day).events.add(new Copy.Own(name, 14 * 60, 15 * 60));
    }

    @Test
    public void showsTheDaysAfterTomorrowWhereThereIsRoom() {
        Copy copy = days(14);
        // Saturday the 2nd and the sixth day on, then one too far.
        on(copy, 2, "Dentist");
        on(copy, 6, "Lunch");
        on(copy, 7, "Too far");
        String free = Content.NOTHING_ON + " today or tomorrow";

        List<Line> all = lines(Content.Widget.CALENDAR, copy, Content.Phone.READ, new ArrayList<>(), NOON);

        assertEquals(
            Arrays.asList(CALENDAR_HEADING, free, "Sat 2", "Dentist / 2:00 PM", "Wed 6", "Lunch / 2:00 PM"),
            texts(Fit.lines(all, 600, 1f, false))
        );
        assertEquals("2027-01-02", all.get(2).day);
        assertEquals("2027-01-02", all.get(3).day);
    }

    @Test
    public void neverGivesALaterDayTodaysRoomOrCountsIt() {
        Copy copy = days(3);
        for (int i = 1; i <= 5; i++) on(copy, 0, "Event " + i);
        on(copy, 2, "Dentist");

        List<Line> all = lines(Content.Widget.CALENDAR, copy, Content.Phone.READ, new ArrayList<>(), NOON);

        // A 2 by 2 one, less its padding.
        assertEquals(
            Arrays.asList(CALENDAR_HEADING, "Event 1 / 2:00 PM", "Event 2 / 2:00 PM", "and 3 more"),
            texts(Fit.lines(all, 170, 1f, false))
        );
    }

    @Test
    public void stopsAtTheLastDayTheCopyHas() {
        Copy copy = days(3);
        on(copy, 2, "Dentist");
        StoredEvent later = new StoredEvent();
        later.title = "Flight";
        later.begin = NOON + 72 * HOUR;
        later.end = NOON + 73 * HOUR;

        Agenda agenda = Agenda.at(NOON, ZONE, Arrays.asList(later), copy);

        assertEquals(Arrays.asList("2027-01-02"), new ArrayList<>(agenda.later.keySet()));
    }

    @Test
    public void stripesAnEventsLineAloneInItsColorOrRose() {
        Copy copy = copy(TODAY);
        copy.days.get(0).events.add(new Copy.Own("Dentist", 14 * 60, 15 * 60));
        StoredEvent blue = new StoredEvent();
        blue.title = "Standup";
        blue.begin = NOON + HOUR;
        blue.end = NOON + 2 * HOUR;
        // No alpha, as a store may give it.
        blue.color = 0x039be5;
        Agenda agenda = Agenda.at(NOON, ZONE, Arrays.asList(blue), copy);

        List<Line> all = Content.of(
            Content.Widget.CALENDAR, copy, agenda, Content.Phone.READ, new ArrayList<>(), NOON, ZONE, Step.LIST
        );

        assertEquals(null, all.get(0).color);
        assertEquals(Integer.valueOf(0xff039be5), all.get(1).color);
        assertEquals(Integer.valueOf(Agenda.OWN_COLOR), all.get(2).color);
        for (Line line : lines(Content.Widget.TODOS, copy, Content.Phone.READ, new ArrayList<>(), NOON)) {
            assertEquals(null, line.color);
        }
    }

    private static List<Line> at(Step step, Content.Widget widget, Copy copy, long now) {
        return lines(widget, copy, Content.Phone.READ, new ArrayList<>(), now, step);
    }

    // A figure's parts, else a line's.
    private static String shown(List<Line> lines) {
        Line line = lines.get(0);
        assertEquals(1, lines.size());
        if (line.kind != Line.Kind.FIGURE) return line.text;

        String word = line.word == null ? "" : line.word + " | ";
        return word + line.figure + " | " + line.text;
    }

    @Test
    public void countsWhatIsOpenInOneColumn() {
        Copy copy = copy(TODAY);

        assertEquals("2 | to do", shown(at(Step.ONE_COLUMN, Content.Widget.TODOS, copy, NOON)));
        assertEquals("2 | habits left", shown(at(Step.ONE_COLUMN, Content.Widget.HABITS, copy, NOON)));

        copy.days.get(0).habits.remove(1);
        assertEquals("1 | habit left", shown(at(Step.ONE_COLUMN, Content.Widget.HABITS, copy, NOON)));

        copy.days.get(0).todos.clear();

        assertEquals("0 | to do", shown(at(Step.ONE_COLUMN, Content.Widget.TODOS, copy, NOON)));
        // No count for a day the copy lacks.
        assertEquals(
            "Open the journal for today's todos",
            shown(at(Step.ONE_COLUMN, Content.Widget.TODOS, copy, NOON + 48 * HOUR))
        );
    }

    @Test
    public void saysTheNextEventsTimeLargeInOneColumn() {
        Copy copy = copy(TODAY);
        List<Copy.Own> events = copy.days.get(0).events;
        events.add(new Copy.Own("Holiday", -1, -1));
        events.add(new Copy.Own("Dentist", 14 * 60, 15 * 60));

        assertEquals("Next | 2:00 PM | Dentist", figureAt(copy, NOON));
        assertEquals("Until | 3:00 PM | Dentist", figureAt(copy, NOON + 2 * HOUR + 1));
        assertEquals("Today | Holiday", figureAt(copy, NOON + 6 * HOUR));
        events.clear();
        assertEquals(Content.NOTHING_ON, figureAt(copy, NOON));
    }

    private static String figureAt(Copy copy, long now) {
        return shown(at(Step.ONE_COLUMN, Content.Widget.CALENDAR, copy, now));
    }

    @Test
    public void keepsEveryStateAtEveryStep() {
        Copy locked = new Copy();
        locked.locked = true;
        for (Step step : Step.values()) {
            for (Content.Widget widget : Content.Widget.values()) {
                assertEquals(Content.LOCKED, shown(at(step, widget, locked, NOON)));
                assertEquals(Content.NEVER_OPENED, shown(at(step, widget, null, NOON)));
            }
        }
        assertEquals(
            Content.NOT_ALLOWED,
            shown(lines(
                Content.Widget.CALENDAR, copy(TODAY), Content.Phone.NOT_ALLOWED, new ArrayList<>(), NOON, Step.ONE_COLUMN
            ))
        );
    }

    @Test
    public void givesOneRowNamesAloneAndTheCombinedOneNothing() {
        Copy copy = copy(TODAY);

        assertEquals(Arrays.asList("Plants", "Bank"), texts(at(Step.ONE_ROW, Content.Widget.TODOS, copy, NOON)));
        assertEquals(Arrays.asList("Stretch", "Read"), texts(at(Step.ONE_ROW, Content.Widget.HABITS, copy, NOON)));
        assertEquals(new ArrayList<>(), texts(at(Step.ONE_ROW, Content.Widget.COMBINED, copy, NOON)));

        copy.days.get(0).events.add(new Copy.Own("Dentist", 14 * 60, 15 * 60));

        assertEquals(
            Arrays.asList("Dentist / Next 2:00 PM"),
            texts(at(Step.ONE_ROW, Content.Widget.CALENDAR, copy, NOON))
        );
    }

    @Test
    public void takesTimesFromTodosAlone() {
        Copy copy = copy(TODAY);
        copy.days.get(0).events.add(new Copy.Own("Dentist", 14 * 60, 15 * 60));
        List<Line> all = lines(Content.Widget.COMBINED, copy, Content.Phone.READ, new ArrayList<>(), NOON);

        assertEquals(
            Arrays.asList("Dentist / Next 2:00 PM", "Plants", "Bank", "Stretch"),
            texts(Content.withoutTodoTimes(all))
        );
    }
}
