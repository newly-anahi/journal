package app.journal.diary.widgets;

import android.Manifest;
import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;
import app.journal.diary.CalendarStore;
import app.journal.diary.R;
import app.journal.diary.StoredCalendar;
import app.journal.diary.StoredEvent;
import java.util.ArrayList;
import java.util.List;
import java.util.TimeZone;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Draws every widget on the home screen, and sets the one alarm that draws them
 * again. It doesn't wake the phone.
 */
public final class WidgetRefresh {

    static final String TICK = "app.journal.diary.widget.TICK";

    private static final long DAY_MILLIS = 24 * 60 * 60_000L;
    // In dp.
    // On each side of the lines, and of the buttons left and right.
    private static final int PADDING = 10;

    private static final ExecutorService DRAWER = Executors.newSingleThreadExecutor();

    private WidgetRefresh() {}

    /** Off the main thread, holding `receiver`'s broadcast open until it's done. */
    static void drawLater(Context context, BroadcastReceiver receiver) {
        Context app = context.getApplicationContext();
        BroadcastReceiver.PendingResult broadcast = receiver.goAsync();
        queue(() -> {
            try {
                draw(app);
            } finally {
                if (broadcast != null) broadcast.finish();
            }
        });
    }

    /** Asks for a draw and returns: the calendar can be slow to answer. */
    public static void drawLater(Context context) {
        Context app = context.getApplicationContext();
        queue(() -> draw(app));
    }

    // One thread, in order: the last draw reads the latest copy.
    static void queue(Runnable job) {
        DRAWER.execute(job);
    }

    // A widget is never worth a crash.
    private static void draw(Context context) {
        try {
            drawAll(context);
        } catch (RuntimeException e) {
            // The next draw tries again.
        }
    }

    private static void drawAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        if (manager == null) return;

        List<int[]> ids = new ArrayList<>();
        int count = 0;
        for (Content.Widget widget : Content.Widget.values()) {
            int[] own = manager.getAppWidgetIds(new ComponentName(context, providerOf(widget)));
            ids.add(own);
            count += own.length;
        }
        PendingIntent alarm = alarm(context);
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (count == 0) {
            alarms.cancel(alarm);
            return;
        }

        long now = System.currentTimeMillis();
        TimeZone zone = TimeZone.getDefault();
        // Should the drawing throw, the next one is still set.
        long next = now + Agenda.REDRAW_MILLIS;
        try {
            next = show(context, manager, ids, now, zone);
        } finally {
            // RTC, not RTC_WAKEUP: nobody reads a widget on a sleeping phone.
            alarms.set(AlarmManager.RTC, next, alarm);
        }
    }

    // Draws them all. Returns when what shows next changes.
    private static long show(Context context, AppWidgetManager manager, List<int[]> ids, long now, TimeZone zone) {
        Copy copy = CopyFile.read(context);
        Content.Phone phone = Content.Phone.READ;
        List<StoredEvent> events = new ArrayList<>();
        List<String> missing = new ArrayList<>();
        // Locked, or never opened: nothing of the calendar shows.
        boolean isShown = copy != null && !copy.locked;
        if (isShown && context.checkSelfPermission(Manifest.permission.READ_CALENDAR) != PackageManager.PERMISSION_GRANTED) {
            phone = Content.Phone.NOT_ALLOWED;
        } else if (isShown) {
            try {
                List<StoredCalendar> calendars = CalendarStore.calendars(context.getContentResolver());
                missing = Content.missingCalendars(calendars);
                events = read(context, now);
            } catch (CalendarStore.NoAnswerException | RuntimeException e) {
                phone = Content.Phone.FAILED;
            }
        }
        Agenda agenda = Agenda.at(now, zone, events, isShown ? copy : new Copy());

        for (Content.Widget widget : Content.Widget.values()) {
            List<Line> lines = Content.of(widget, copy, agenda, phone, missing, now, zone);
            for (int id : ids.get(widget.ordinal())) {
                manager.updateAppWidget(id, view(context, widget, lines, manager.getAppWidgetOptions(id)));
            }
        }

        return agenda.nextChange(now, zone);
    }

    private static Class<?> providerOf(Content.Widget widget) {
        switch (widget) {
            case COMBINED:
                return CombinedWidget.class;
            case TODOS:
                return TodosWidget.class;
            case HABITS:
                return HabitsWidget.class;
            default:
                return CalendarWidget.class;
        }
    }

    private static PendingIntent alarm(Context context) {
        Intent tick = new Intent(context, SystemChangeReceiver.class).setAction(TICK);
        return PendingIntent.getBroadcast(context, 0, tick, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    // Today's and tomorrow's, a day wider each end: all-day ones sit in UTC.
    private static List<StoredEvent> read(Context context, long now) throws CalendarStore.NoAnswerException {
        return CalendarStore.events(context.getContentResolver(), now - 2 * DAY_MILLIS, now + 3 * DAY_MILLIS);
    }

    // A size in dp. Android gives a smallest and a largest, one per orientation.
    private static int sizeOf(Context context, Bundle options, String portrait, String landscape) {
        int orientation = context.getResources().getConfiguration().orientation;
        String key = orientation == Configuration.ORIENTATION_LANDSCAPE ? landscape : portrait;

        return options == null ? 0 : options.getInt(key);
    }

    private static RemoteViews view(Context context, Content.Widget widget, List<Line> lines, Bundle options) {
        boolean hasFoot = widget == Content.Widget.COMBINED;
        int chrome = hasFoot ? 2 * PADDING + Foot.HEIGHT : 2 * PADDING;
        // Larger text makes taller lines.
        float scale = context.getResources().getConfiguration().fontScale;
        int height = sizeOf(
            context,
            options,
            AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT,
            AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT
        );
        String today = Days.dayOf(System.currentTimeMillis(), TimeZone.getDefault());
        boolean isCalendar = widget == Content.Widget.CALENDAR;
        String place = isCalendar ? WidgetTap.CALENDAR : WidgetTap.TODAY;

        RemoteViews view = new RemoteViews(context.getPackageName(), R.layout.widget);
        view.setOnClickPendingIntent(R.id.widget, open(context, place, isCalendar ? today : null));
        view.removeAllViews(R.id.lines);
        for (Line each : Fit.lines(lines, height - chrome, scale)) {
            view.addView(R.id.lines, lineView(context, each));
        }
        if (hasFoot) {
            int width = sizeOf(
                context,
                options,
                AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH,
                AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH
            );
            addFoot(context, view, Foot.showsWords(width - 2 * PADDING, scale));
        }
        return view;
    }

    private static void addFoot(Context context, RemoteViews view, boolean showsWords) {
        view.setViewVisibility(R.id.buttons, View.VISIBLE);
        setButton(context, view, R.id.new_todo, R.id.new_todo_word, WidgetTap.NEW_TODO, showsWords);
        setButton(context, view, R.id.voice, R.id.voice_word, WidgetTap.VOICE, showsWords);
        setButton(context, view, R.id.diary, R.id.diary_word, WidgetTap.DIARY, showsWords);
    }

    private static void setButton(Context context, RemoteViews view, int button, int word, String place, boolean showsWord) {
        view.setOnClickPendingIntent(button, open(context, place, null));
        view.setViewVisibility(word, showsWord ? View.VISIBLE : View.GONE);
    }

    private static RemoteViews lineView(Context context, Line line) {
        RemoteViews view = new RemoteViews(context.getPackageName(), layoutOf(line));
        view.setTextViewText(R.id.text, line.text);
        view.setOnClickPendingIntent(R.id.line, open(context, line.place, line.day));
        if (line.isItem()) {
            view.setTextViewText(R.id.time, line.time == null ? "" : line.time);
            view.setViewVisibility(R.id.time, line.time == null ? View.GONE : View.VISIBLE);
        }
        if (line.color != null) {
            view.setInt(R.id.stripe, "setColorFilter", line.color);
        }
        if (line.kind == Line.Kind.HELD) {
            // The filled background says it to the eye only.
            String time = line.time == null ? "" : ", " + line.time;
            view.setContentDescription(R.id.line, "Held: " + line.text + time);
        }
        return view;
    }

    private static int layoutOf(Line line) {
        switch (line.kind) {
            case ROW:
                return line.color == null ? R.layout.widget_row : R.layout.widget_row_event;
            case HELD:
                return R.layout.widget_row_held;
            case HEADER:
                return R.layout.widget_header;
            case MORE:
                return R.layout.widget_more;
            default:
                return R.layout.widget_note;
        }
    }

    private static PendingIntent open(Context context, String place, String day) {
        Intent intent = WidgetTap.intent(context, place, day);

        return PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }
}
