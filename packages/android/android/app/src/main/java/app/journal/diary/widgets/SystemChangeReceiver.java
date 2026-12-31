package app.journal.diary.widgets;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Draws the widgets again on its alarm, a reboot, an app update, and a changed
 * time, time zone or language.
 */
public class SystemChangeReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (action == null) return;

        switch (action) {
            case WidgetRefresh.TICK:
            case Intent.ACTION_BOOT_COMPLETED:
            case Intent.ACTION_MY_PACKAGE_REPLACED:
            case Intent.ACTION_TIMEZONE_CHANGED:
            case Intent.ACTION_TIME_CHANGED:
            case Intent.ACTION_LOCALE_CHANGED:
                WidgetRefresh.drawLater(context, this);
                break;
        }
    }
}
