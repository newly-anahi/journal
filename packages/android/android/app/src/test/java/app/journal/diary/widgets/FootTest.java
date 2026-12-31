package app.journal.diary.widgets;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class FootTest {

    @Test
    public void showsWordsOnlyWhereAThirdHoldsThem() {
        // Three of five columns, then two of four.
        assertTrue(Foot.showsWords(183, 1f));
        assertFalse(Foot.showsWords(146, 1f));
        // Larger text needs a wider widget.
        assertFalse(Foot.showsWords(183, 1.5f));
    }

    @Test
    public void takesItsPlacesAndNoOthers() {
        for (String place : new String[] { WidgetTap.NEW_TODO, WidgetTap.VOICE, WidgetTap.DIARY, WidgetTap.TODAY }) {
            assertTrue(WidgetTap.isKnown(place));
        }
        assertFalse(WidgetTap.isKnown("record"));
        assertFalse(WidgetTap.isKnown(null));
    }
}
