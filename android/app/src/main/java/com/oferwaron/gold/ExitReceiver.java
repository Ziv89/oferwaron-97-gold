package com.oferwaron.gold;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import androidx.core.app.NotificationManagerCompat;

/** "Exit app" button on a Live Alert notification: dismiss it and close the app. */
public class ExitReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        int id = intent.getIntExtra(AlertMessagingService.EXTRA_NOTIFICATION_ID, 0);
        if (id != 0) NotificationManagerCompat.from(context).cancel(id);
        MainActivity.exitIfRunning();
    }
}
