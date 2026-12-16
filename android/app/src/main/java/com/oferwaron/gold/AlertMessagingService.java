package com.oferwaron.gold;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import com.capacitorjs.plugins.pushnotifications.MessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.util.Map;

/**
 * Live Alert push notifications with "Open" and "Exit app" buttons.
 *
 * The pushLiveAlert Cloud Function sends data-only messages (title, body,
 * path, alertId), so this service always builds the notification itself -
 * Firebase's automatic notifications can't have buttons. Tapping it (or
 * "Open") opens the app on Live Trading through the push plugin's
 * pushNotificationActionPerformed event; "Exit app" closes the app
 * (ExitReceiver). While the app is on screen no notification is shown - the
 * in-app pop-up does that job.
 */
public class AlertMessagingService extends MessagingService {

    static final String CHANNEL_ID = "live_alerts";
    static final String EXTRA_NOTIFICATION_ID = "notificationId";

    @Override
    public void onMessageReceived(@NonNull RemoteMessage message) {
        super.onMessageReceived(message);

        Map<String, String> data = message.getData();
        String body = data.get("body");
        if (body == null || body.isEmpty() || MainActivity.isInForeground()) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
            && ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            return;
        }

        String title = data.get("title");
        String alertId = data.get("alertId");
        int id = alertId != null ? alertId.hashCode() : (int) System.currentTimeMillis();

        ensureChannel(this);

        // Same extras the push plugin reads on a tap -> pushNotificationActionPerformed in JS
        Intent open = new Intent(this, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        open.putExtra("google.message_id", message.getMessageId() != null ? message.getMessageId() : String.valueOf(id));
        for (Map.Entry<String, String> entry : data.entrySet()) {
            open.putExtra(entry.getKey(), entry.getValue());
        }
        PendingIntent openIntent = PendingIntent.getActivity(
            this, id, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        Intent exit = new Intent(this, ExitReceiver.class);
        exit.putExtra(EXTRA_NOTIFICATION_ID, id);
        PendingIntent exitIntent = PendingIntent.getBroadcast(
            this, id, exit, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_notify)
            .setColor(ContextCompat.getColor(this, R.color.notification_gold))
            .setContentTitle(title != null && !title.isEmpty() ? title : getString(R.string.app_name))
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_MESSAGE)
            .setAutoCancel(true)
            .setContentIntent(openIntent)
            .addAction(0, getString(R.string.notification_open), openIntent)
            .addAction(0, getString(R.string.notification_exit), exitIntent);

        NotificationManagerCompat.from(this).notify(id, builder.build());
    }

    // The app creates this channel too (PushNotifications.jsx) - this covers
    // a message arriving before the app has run since an update
    static void ensureChannel(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager == null || manager.getNotificationChannel(CHANNEL_ID) != null) return;
        NotificationChannel channel = new NotificationChannel(
            CHANNEL_ID, context.getString(R.string.notification_channel_name), NotificationManager.IMPORTANCE_HIGH);
        channel.setDescription(context.getString(R.string.notification_channel_description));
        manager.createNotificationChannel(channel);
    }
}
