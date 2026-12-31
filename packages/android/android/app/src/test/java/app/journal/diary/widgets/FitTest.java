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
        return count * 28;
    }

    private static List<Line> fit(List<Line> lines, int room) {
        return Fit.lines(lines, room, 1f);
    }

    private static List<Line> todos(int count) {
        List<Line> todos = new ArrayList<>();
        todos.add(line(Line.Kind.HEADER, "To do"));
        for (int i = 1; i <= count; i++) todos.add(line(Line.Kind.ROW, "t" + i));
        return todos;
    }

    @Test
    public void holdsFiveTodosInTwoRowsOfTheHomeScreenAndCountsTheRest() {
        assertEquals(Arrays.asList("To do", "t1", "t2", "t3", "t4", "t5"), texts(fit(todos(5), 200)));
        // 22 and six rows are 190, seven are 218.
        assertEquals(7, fit(todos(6), 200).size());
        assertEquals(
            Arrays.asList("To do", "t1", "t2", "t3", "t4", "t5", "and 2 more"),
            texts(fit(todos(7), 200))
        );
    }

    @Test
    public void givesARowWithATimeMoreThanOneWithout() {
        Line timed = new Line(Line.Kind.ROW, "a", "4:00 PM", WidgetTap.TODOS, null);
        Line plain = line(Line.Kind.ROW, "b");

        assertEquals(39, Fit.heightOf(timed, 1f));
        assertEquals(28, Fit.heightOf(plain, 1f));
        // Larger text, taller lines, never under what it takes.
        assertEquals(50, Fit.heightOf(timed, 1.3f));
        assertEquals(29, Fit.heightOf(plain, 1.3f));
        assertEquals(Arrays.asList("a", "b"), texts(fit(Arrays.asList(timed, plain), 67)));
        assertEquals(Arrays.asList("a", "and 1 more"), texts(fit(Arrays.asList(timed, plain), 66)));
    }

    @Test
    public void showsAllThatFit() {
        assertEquals(texts(LINES), texts(fit(LINES, 134)));
    }

    @Test
    public void dropsTheFirstHeadingWhereThereIsLittleRoom() {
        assertEquals(Arrays.asList("t1", "t2", "and 3 more"), texts(fit(todos(5), 82)));
        assertEquals("To do", texts(fit(todos(5), 200)).get(0));
        assertEquals(Arrays.asList("t1"), texts(fit(todos(5), 0)));
    }

    @Test
    public void saysHowManyRowsAreLeftNeverEndingOnAHeader() {
        assertEquals(Arrays.asList("a", "b", "and 2 more"), texts(fit(LINES, rows(2) + 22 + 22)));
        assertEquals(Arrays.asList("a", "and 3 more"), texts(fit(LINES, rows(1) + 22)));
        assertEquals(Arrays.asList("a"), texts(fit(LINES, rows(1))));
    }
}
