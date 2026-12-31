package app.journal.diary;

import android.content.ContentResolver;
import android.content.ContentUris;
import android.database.Cursor;
import android.net.Uri;
import android.provider.CalendarContract.Attendees;
import android.provider.CalendarContract.Calendars;
import android.provider.CalendarContract.Events;
import android.provider.CalendarContract.Instances;
import java.util.ArrayList;
import java.util.List;

/**
 * Reads Android's own calendar store, for the plugin and the widgets. Writes,
 * caches and logs nothing. Each read returns every row or throws.
 */
public final class CalendarStore {

    /** The store didn't answer. Other failures are the store's own exceptions. */
    public static final class NoAnswerException extends Exception {}

    private static final String[] EVENT_COLUMNS = {
        Instances.EVENT_ID,
        Events.TITLE,
        Instances.BEGIN,
        Instances.END,
        Events.ALL_DAY,
        Events.EVENT_LOCATION,
        Events.DESCRIPTION,
        Calendars.CALENDAR_DISPLAY_NAME,
        Events.DISPLAY_COLOR,
        Events.SELF_ATTENDEE_STATUS
    };
    // Shown calendars only, and no canceled event. A status can be null.
    private static final String SHOWN_EVENTS =
        Calendars.VISIBLE + " = 1 AND (" + Events.STATUS + " IS NULL OR " + Events.STATUS + " != " + Events.STATUS_CANCELED + ")";
    private static final String[] CALENDAR_COLUMNS = {
        Calendars.CALENDAR_DISPLAY_NAME,
        Calendars.ACCOUNT_TYPE,
        Calendars.VISIBLE,
        Calendars.SYNC_EVENTS
    };

    private CalendarStore() {}

    private interface Row<T> {
        T read(Cursor cursor);
    }

    /** Every occurrence overlapping `from` to `to`, epoch ms, repeating ones expanded. */
    public static List<StoredEvent> events(ContentResolver resolver, long from, long to) throws NoAnswerException {
        // The range is part of the address.
        Uri.Builder range = Instances.CONTENT_URI.buildUpon();
        ContentUris.appendId(range, from);
        ContentUris.appendId(range, to);

        return read(resolver, range.build(), EVENT_COLUMNS, SHOWN_EVENTS, CalendarStore::toEvent);
    }

    /** Every calendar, hidden ones too. */
    public static List<StoredCalendar> calendars(ContentResolver resolver) throws NoAnswerException {
        return read(resolver, Calendars.CONTENT_URI, CALENDAR_COLUMNS, null, CalendarStore::toCalendar);
    }

    private static <T> List<T> read(ContentResolver resolver, Uri uri, String[] columns, String where, Row<T> row)
        throws NoAnswerException {
        try (Cursor cursor = resolver.query(uri, columns, where, null, null)) {
            if (cursor == null) throw new NoAnswerException();

            List<T> rows = new ArrayList<>();
            while (cursor.moveToNext()) {
                rows.add(row.read(cursor));
            }
            return rows;
        }
    }

    // In the order of EVENT_COLUMNS.
    private static StoredEvent toEvent(Cursor cursor) {
        StoredEvent event = new StoredEvent();
        event.id = cursor.getLong(0);
        event.title = textAt(cursor, 1);
        event.begin = cursor.getLong(2);
        event.end = cursor.getLong(3);
        event.allDay = cursor.getInt(4) == 1;
        event.location = textAt(cursor, 5);
        event.description = textAt(cursor, 6);
        event.calendar = textAt(cursor, 7);
        event.color = cursor.isNull(8) ? null : cursor.getInt(8);
        event.declined = cursor.getInt(9) == Attendees.ATTENDEE_STATUS_DECLINED;
        return event;
    }

    // In the order of CALENDAR_COLUMNS.
    private static StoredCalendar toCalendar(Cursor cursor) {
        StoredCalendar calendar = new StoredCalendar();
        calendar.name = textAt(cursor, 0);
        calendar.accountType = textAt(cursor, 1);
        calendar.visible = cursor.getInt(2) == 1;
        calendar.synced = cursor.getInt(3) == 1;
        return calendar;
    }

    private static String textAt(Cursor cursor, int column) {
        return cursor.isNull(column) ? null : cursor.getString(column);
    }
}
