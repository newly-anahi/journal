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

    @Test
    public void countsTheLinesAHeightHolds() {
        assertEquals(4, Fit.room(180, 24, 36));
        assertEquals(1, Fit.room(0, 24, 36));
    }

    @Test
    public void showsAllThatFit() {
        assertEquals(texts(LINES), texts(Fit.lines(LINES, 5)));
    }

    @Test
    public void dropsTheFirstHeadingInTwoLinesOrFewerSoARowShows() {
        List<Line> todos = Arrays.asList(
            line(Line.Kind.HEADER, "To do"),
            line(Line.Kind.ROW, "a"),
            line(Line.Kind.ROW, "b"),
            line(Line.Kind.ROW, "c")
        );

        assertEquals(Arrays.asList("To do", "a", "and 2 more"), texts(Fit.lines(todos, 3)));
        assertEquals(Arrays.asList("a", "and 2 more"), texts(Fit.lines(todos, 2)));
        assertEquals(Arrays.asList("a"), texts(Fit.lines(todos, 1)));
    }

    @Test
    public void saysHowManyRowsAreLeftNeverEndingOnAHeader() {
        assertEquals(Arrays.asList("a", "b", "and 2 more"), texts(Fit.lines(LINES, 4)));
        assertEquals(Arrays.asList("a", "and 3 more"), texts(Fit.lines(LINES, 2)));
        assertEquals(Arrays.asList("a"), texts(Fit.lines(LINES, 1)));
    }
}
