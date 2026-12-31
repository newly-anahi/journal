package app.journal.diary.widgets;

import static org.junit.Assert.assertEquals;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import org.junit.Test;

public class FitTest {

    private static Line line(Line.Kind kind, String text) {
        return new Line(kind, text, null, WidgetTap.CALENDAR, null);
    }

    private static List<String> texts(List<Line> lines) {
        List<String> texts = new ArrayList<>();
        for (Line each : lines) texts.add(each.text);
        return texts;
    }

    private static final List<Line> LINES = Arrays.asList(
        line(Line.Kind.ROW, "a"),
        line(Line.Kind.ROW, "b"),
        line(Line.Kind.HEADER, "Tomorrow"),
        line(Line.Kind.ROW, "c"),
        line(Line.Kind.ROW, "d")
    );

    // Dp that hold that many rows of a name alone.
    private static int rows(int count) {
        return count * 30;
    }

    private static List<Line> fit(List<Line> lines, int room) {
        return Fit.lines(lines, room, 1f, false);
    }

    private static List<Line> todos(int count) {
        List<Line> todos = new ArrayList<>();
        todos.add(line(Line.Kind.HEADER, "To do"));
        for (int i = 1; i <= count; i++) todos.add(line(Line.Kind.ROW, "t" + i));
        return todos;
    }

    @Test
    public void holdsFiveTodosInTwoRowsOfTheHomeScreenAndCountsTheRest() {
        // 200 less the padding, 10 above and below.
        assertEquals(Arrays.asList("To do", "t1", "t2", "t3", "t4", "t5"), texts(fit(todos(5), 180)));
        assertEquals(Arrays.asList("To do", "t1", "t2", "t3", "t4", "and 3 more"), texts(fit(todos(7), 180)));
    }

    @Test
    public void givesARowWithATimeMoreThanOneWithout() {
        Line timed = new Line(Line.Kind.ROW, "a", "4:00 PM", WidgetTap.TODOS, null);
        Line plain = line(Line.Kind.ROW, "b");

        assertEquals(44, Fit.heightOf(timed, 1f, false));
        assertEquals(30, Fit.heightOf(plain, 1f, false));
        // Larger text, taller lines, never under what it takes.
        assertEquals(55, Fit.heightOf(timed, 1.3f, false));
        assertEquals(34, Fit.heightOf(plain, 1.3f, false));
        assertEquals(Arrays.asList("a", "b"), texts(fit(Arrays.asList(timed, plain), 74)));
        assertEquals(Arrays.asList("a", "and 1 more"), texts(fit(Arrays.asList(timed, plain), 73)));
    }

    @Test
    public void showsAllThatFit() {
        assertEquals(texts(LINES), texts(fit(LINES, 142)));
    }

    @Test
    public void fitsMoreRowsWithTheTimesBeside() {
        List<Line> timed = new ArrayList<>();
        for (int i = 1; i <= 4; i++) {
            timed.add(new Line(Line.Kind.ROW, "t" + i, "4:00 PM", WidgetTap.TODOS, null));
        }

        assertEquals(30, Fit.heightOf(timed.get(0), 1f, true));
        assertEquals(Arrays.asList("t1", "and 3 more"), texts(Fit.lines(timed, 90, 1f, false)));
        assertEquals(Arrays.asList("t1", "t2", "and 2 more"), texts(Fit.lines(timed, 90, 1f, true)));
    }

    @Test
    public void neverEndsItsExtrasOnAHeading() {
        List<Line> lines = Arrays.asList(
            line(Line.Kind.ROW, "a"),
            line(Line.Kind.HEADER, "Sat 2").asSample(),
            line(Line.Kind.ROW, "b").asSample()
        );

        assertEquals(Arrays.asList("a", "Sat 2", "b"), texts(fit(lines, rows(2) + 22)));
        // Room for the heading, not for what's under it.
        assertEquals(Arrays.asList("a"), texts(fit(lines, rows(2) + 21)));
        assertEquals(Arrays.asList("a"), texts(fit(lines.subList(0, 2), 200)));
    }

    @Test
    public void saysHowManyRowsAreLeftNeverEndingOnAHeader() {
        assertEquals(Arrays.asList("a", "b", "and 2 more"), texts(fit(LINES, rows(2) + 22 + 22)));
        assertEquals(Arrays.asList("a", "and 3 more"), texts(fit(LINES, rows(1) + 22)));
        assertEquals(Arrays.asList("a"), texts(fit(LINES, rows(1))));
    }
}
