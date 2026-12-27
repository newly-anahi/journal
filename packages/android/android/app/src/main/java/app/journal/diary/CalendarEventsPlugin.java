package app.journal.diary;

import android.Manifest;
import android.content.ActivityNotFoundException;
import android.content.ContentUris;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.CalendarContract.Attendees;
import android.provider.CalendarContract.Calendars;
import android.provider.CalendarContract.Events;
import android.provider.CalendarContract.Instances;
import android.provider.Settings;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;
import org.json.JSONObject;

/**
 * Reads the events in Android's own calendar store, where each account's sync puts them.
 * Writes, caches and logs nothing. The page asks for the permission through
 * checkPermissions and requestPermissions, which every plugin has.
 */
@CapacitorPlugin(
    name = "CalendarEvents",
    permissions = { @Permission(alias = "calendar", strings = { Manifest.permission.READ_CALENDAR }) }
)
public class CalendarEventsPlugin extends Plugin {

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

    // Every occurrence overlapping `from` to `to`, in epoch ms, repeating ones expanded.
    @PluginMethod
    public void events(PluginCall call) {
        long from = call.getData().optLong("from", -1);
        long to = call.getData().optLong("to", -1);
        if (from < 0 || to < from) {
            call.reject("No dates to read the calendar for");
            return;
        }

        // The range is part of the address.
        Uri.Builder range = Instances.CONTENT_URI.buildUpon();
        ContentUris.appendId(range, from);
        ContentUris.appendId(range, to);

        read(call, "events", range.build(), EVENT_COLUMNS, SHOWN_EVENTS, this::toEvent);
    }

    @PluginMethod
    public void calendars(PluginCall call) {
        read(call, "calendars", Calendars.CONTENT_URI, CALENDAR_COLUMNS, null, this::toCalendar);
    }

    // This app's details screen in Android's settings, which leads to its permissions.
    @PluginMethod
    public void openSettings(PluginCall call) {
        Uri app = Uri.fromParts("package", getContext().getPackageName(), null);

        try {
            getActivity().startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, app));
        } catch (ActivityNotFoundException e) {
            call.reject("Couldn't open Android's settings");
            return;
        }

        call.resolve();
    }

    private interface Row {
        JSObject read(Cursor cursor);
    }

    // Resolves with every row under `name`, or rejects: never a short list.
    private void read(PluginCall call, String name, Uri uri, String[] columns, String where, Row row) {
        if (getPermissionState("calendar") != PermissionState.GRANTED) {
            call.reject("Journal isn't allowed to read your calendar");
            return;
        }

        JSArray rows = new JSArray();
        try (Cursor cursor = getContext().getContentResolver().query(uri, columns, where, null, null)) {
            if (cursor == null) {
                call.reject("The phone's calendar didn't answer");
                return;
            }
            while (cursor.moveToNext()) {
                rows.put(row.read(cursor));
            }
        } catch (RuntimeException e) {
            call.reject("The phone's calendar couldn't be read");
            return;
        }

        call.resolve(new JSObject().put(name, rows));
    }

    // In the order of EVENT_COLUMNS.
    private JSObject toEvent(Cursor cursor) {
        boolean allDay = cursor.getInt(4) == 1;
        long begin = cursor.getLong(2);
        long end = cursor.getLong(3);

        JSObject event = new JSObject();
        event.put("id", cursor.getLong(0));
        event.put("title", textAt(cursor, 1));
        event.put("allDay", allDay);
        if (allDay) {
            event.put("start", toUtcDate(begin));
            event.put("end", toUtcDate(end));
        } else {
            event.put("start", begin);
            event.put("end", end);
        }
        event.put("place", textAt(cursor, 5));
        event.put("description", textAt(cursor, 6));
        event.put("calendar", textAt(cursor, 7));
        event.put("color", colorAt(cursor, 8));
        event.put("declined", cursor.getInt(9) == Attendees.ATTENDEE_STATUS_DECLINED);
        return event;
    }

    // In the order of CALENDAR_COLUMNS.
    private JSObject toCalendar(Cursor cursor) {
        JSObject calendar = new JSObject();
        calendar.put("name", textAt(cursor, 0));
        calendar.put("accountType", textAt(cursor, 1));
        calendar.put("visible", cursor.getInt(2) == 1);
        calendar.put("synced", cursor.getInt(3) == 1);
        return calendar;
    }

    // JSONObject drops a key set to Java's null.
    private Object textAt(Cursor cursor, int column) {
        return cursor.isNull(column) ? JSONObject.NULL : cursor.getString(column);
    }

    // "#RRGGBB", or null.
    private Object colorAt(Cursor cursor, int column) {
        if (cursor.isNull(column)) return JSONObject.NULL;

        return String.format(Locale.ROOT, "#%06X", cursor.getInt(column) & 0xFFFFFF);
    }

    // An all-day event is stored at UTC midnight, its end on the day after its last.
    private String toUtcDate(long millis) {
        SimpleDateFormat format = new SimpleDateFormat("yyyy-MM-dd", Locale.ROOT);
        format.setTimeZone(TimeZone.getTimeZone("UTC"));
        return format.format(new Date(millis));
    }
}
