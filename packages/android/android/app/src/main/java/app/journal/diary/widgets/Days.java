package app.journal.diary.widgets;

import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.GregorianCalendar;
import java.util.Locale;
import java.util.TimeZone;

/** Days as `YYYY-MM-DD` text, and their moments in epoch ms. No Android in it. */
final class Days {

    private static final TimeZone UTC = TimeZone.getTimeZone("UTC");

    private Days() {}

    static String dayOf(long millis, TimeZone zone) {
        return format("yyyy-MM-dd", millis, zone);
    }

    /** The day a UTC midnight stands for, like an all-day event's. */
    static String utcDayOf(long millis) {
        return dayOf(millis, UTC);
    }

    /** "1:30 PM", as the app shows a time. */
    static String timeOf(long millis, TimeZone zone) {
        return format("h:mm a", millis, zone);
    }

    /** "Thu 31 Dec", the app's short form of a day. */
    static String shortOf(String day) {
        return format("EEE d MMM", startOf(day, UTC), UTC);
    }

    static String plus(String day, int days) {
        Calendar calendar = at(day, UTC);
        calendar.add(Calendar.DAY_OF_MONTH, days);
        return dayOf(calendar.getTimeInMillis(), UTC);
    }

    /** `minutes` on the clock of `day`, so a 23 or 25 hour day lines up. */
    static long millisAt(String day, int minutes, TimeZone zone) {
        Calendar calendar = at(day, zone);
        calendar.set(Calendar.HOUR_OF_DAY, minutes / 60);
        calendar.set(Calendar.MINUTE, minutes % 60);
        return calendar.getTimeInMillis();
    }

    static long startOf(String day, TimeZone zone) {
        return millisAt(day, 0, zone);
    }

    private static Calendar at(String day, TimeZone zone) {
        Calendar calendar = new GregorianCalendar(zone, Locale.US);
        calendar.clear();
        calendar.set(
            Integer.parseInt(day.substring(0, 4)),
            Integer.parseInt(day.substring(5, 7)) - 1,
            Integer.parseInt(day.substring(8, 10))
        );
        return calendar;
    }

    private static String format(String pattern, long millis, TimeZone zone) {
        SimpleDateFormat format = new SimpleDateFormat(pattern, Locale.US);
        format.setTimeZone(zone);
        return format.format(new Date(millis));
    }
}
