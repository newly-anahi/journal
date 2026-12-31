package app.journal.diary.widgets;

/** The combined widget's buttons, under its lines in every state. No Android in it. */
final class Foot {

    /** In dp, the gap above the buttons included. */
    static final int HEIGHT = 52;

    // In dp: an icon and its gap, and the longest word at the usual text size.
    private static final int ICON = 26;
    private static final int WORD = 40;

    private Foot() {}

    /** Whether a third of `width` dp holds an icon beside its word. */
    static boolean showsWords(int width, float fontScale) {
        return width / 3 >= ICON + WORD * fontScale;
    }
}
