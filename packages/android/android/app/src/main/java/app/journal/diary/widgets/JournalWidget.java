package app.journal.diary.widgets;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.os.Bundle;

/** What the four widgets share: Android asks each to be drawn. */
abstract class JournalWidget extends AppWidgetProvider {

    // Also after a reboot and an app update.
    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        WidgetRefresh.drawLater(context, this);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        WidgetRefresh.drawLater(context, this);
    }

    // The last of one kind is gone: drawing drops the alarm if none is left.
    @Override
    public void onDisabled(Context context) {
        WidgetRefresh.drawLater(context, this);
    }
}
