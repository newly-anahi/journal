package app.journal.diary.widgets;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import app.journal.diary.MainActivity;

/** Where a tap on a widget goes, as the intent that opens the app carries it. */
public final class WidgetTap {

    static final String TODAY = "today";
    static final String TODOS = "todos";
    static final String HABITS = "habits";
    static final String CALENDAR = "calendar";

    private static final String PLACE = "app.journal.diary.widget.PLACE";
    private static final String DAY = "app.journal.diary.widget.DAY";

    public final String place;
    /** The calendar's `YYYY-MM-DD`, else null. */
    public final String day;

    private WidgetTap(String place, String day) {
        this.place = place;
        this.day = day;
    }

    // Any app can start the activity: only the known values come in.
    public static WidgetTap read(Intent intent) {
        String place = intent.getStringExtra(PLACE);
        if (place == null) return null;

        boolean isKnown = place.equals(TODAY) || place.equals(TODOS) || place.equals(HABITS) || place.equals(CALENDAR);
        if (!isKnown) return null;

        String day = intent.getStringExtra(DAY);
        boolean isDay = day != null && day.matches("\\d{4}-\\d{2}-\\d{2}");
        return new WidgetTap(place, isDay ? day : null);
    }

    public static void forget(Intent intent) {
        intent.removeExtra(PLACE);
        intent.removeExtra(DAY);
    }

    static Intent intent(Context context, String place, String day) {
        // The address tells two pending intents apart: extras don't.
        Uri address = new Uri.Builder()
            .scheme("journal-widget")
            .authority(place)
            .appendPath(day == null ? "" : day)
            .build();

        Intent intent = new Intent(context, MainActivity.class)
            .setData(address)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            .putExtra(PLACE, place);
        if (day != null) intent.putExtra(DAY, day);
        return intent;
    }
}
