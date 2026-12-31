package app.journal.diary.widgets;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import org.junit.Test;

public class StepTest {

    private static List<Line> timed(String time) {
        return Arrays.asList(
            new Line(Line.Kind.ROW, "a", null, WidgetTap.TODOS, null),
            new Line(Line.Kind.ROW, "b", time, WidgetTap.TODOS, null)
        );
    }

    @Test
    public void stepsAtOneColumnAndOneRow() {
        Content.Widget todos = Content.Widget.TODOS;

        assertEquals(Step.ONE_COLUMN, Step.of(todos, 109, 300));
        assertEquals(Step.ONE_COLUMN, Step.of(todos, 109, 109));
        assertEquals(Step.ONE_ROW, Step.of(todos, 110, 109));
        assertEquals(Step.LIST, Step.of(todos, 110, 110));
        // The combined one has no one column.
        assertEquals(Step.ONE_ROW, Step.of(Content.Widget.COMBINED, 109, 109));
        assertEquals(Step.LIST, Step.of(Content.Widget.COMBINED, 109, 110));
    }

    @Test
    public void holdsTwoNamesAndTheRestInOneRow() {
        List<Line> names = new ArrayList<>();
        for (int i = 1; i <= 5; i++) {
            names.add(new Line(Line.Kind.ROW, "t" + i, null, WidgetTap.TODOS, null));
        }
        // A row of the home screen, less the padding.
        int room = 95 - 2 * Step.ONE_ROW.padding;

        List<Line> fitted = Fit.lines(names, room, 1f, false);

        assertEquals(3, fitted.size());
        assertEquals("t2", fitted.get(1).text);
        assertEquals("and 3 more", fitted.get(2).text);
    }

    @Test
    public void putsTimesBesideWhereANameKeepsItsRoom() {
        assertTrue(Step.isBeside(timed("4:00 PM"), 183, 1f));
        assertFalse(Step.isBeside(timed("4:00 PM"), 182, 1f));
        assertFalse(Step.isBeside(timed("4:00 PM"), 183, 1.3f));
    }

    @Test
    public void standsBesideOnAGridOf78DpColumns() {
        // Widths less the widget's padding: to do 3 wide, calendar 2 and 3, combined 4.
        assertTrue(Step.isBeside(timed("12:00 PM"), 214, 1f));
        assertFalse(Step.isBeside(timed("2:00 PM"), 136, 1f));
        assertTrue(Step.isBeside(timed("12:30 PM"), 214, 1f));
        assertTrue(Step.isBeside(timed("Tomorrow 12:30 PM"), 292, 1f));
    }
}
