package com.bitestheory.rider;

import android.app.Notification;
import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.util.Log;

import androidx.core.app.NotificationCompat;

import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * Accept / Reject buttons on the new-order alarm. Answers the backend straight
 * from the notification (the app does not need to open), then replaces the
 * alarm with a short confirmation. Uses the URL and rider token the on-duty
 * service saved.
 */
public class OrderActionReceiver extends BroadcastReceiver {

    static final String ACCEPT = "com.bitestheory.rider.ORDER_ACCEPT";
    static final String REJECT = "com.bitestheory.rider.ORDER_REJECT";
    /** ring offers: first rider to accept gets the order */
    static final String OFFER_ACCEPT = "com.bitestheory.rider.OFFER_ACCEPT";
    static final String OFFER_DECLINE = "com.bitestheory.rider.OFFER_DECLINE";
    static final String EXTRA_ORDER_ID = "orderId";
    static final String EXTRA_ORDER_NUMBER = "orderNumber";

    @Override
    public void onReceive(Context context, Intent intent) {
        final String action = intent.getAction();
        final long orderId = intent.getLongExtra(EXTRA_ORDER_ID, 0);
        final String number = intent.getStringExtra(EXTRA_ORDER_NUMBER);
        final boolean offer = OFFER_ACCEPT.equals(action) || OFFER_DECLINE.equals(action);
        if (orderId <= 0 || (!offer && !ACCEPT.equals(action) && !REJECT.equals(action))) return;

        final Context app = context.getApplicationContext();
        final NotificationManager nm = (NotificationManager) app.getSystemService(Context.NOTIFICATION_SERVICE);
        final int alarmId = RiderTrackingService.NOTIF_ALARM_BASE + (int) (orderId % 100000);
        if (nm != null) nm.cancel(alarmId); // stop the ringing at once

        SharedPreferences prefs = app.getSharedPreferences(RiderTrackingService.PREFS, Context.MODE_PRIVATE);
        final String pingUrl = prefs.getString(RiderTrackingService.EXTRA_URL, null);
        final String token = prefs.getString(RiderTrackingService.EXTRA_TOKEN, null);
        if (pingUrl == null || token == null || !pingUrl.contains("/delivery-partners/")) {
            confirm(app, nm, alarmId, "Open the app to answer order " + number, "You are logged out of on-duty mode.");
            return;
        }
        final String base = pingUrl.substring(0, pingUrl.indexOf("/delivery-partners/"));
        final boolean accept = ACCEPT.equals(action) || OFFER_ACCEPT.equals(action);
        final String url = offer
            ? base + "/delivery/offers/" + orderId + (accept ? "/accept" : "/decline")
            : base + "/orders/" + orderId + (accept ? "/rider/accept" : "/rider/reject");

        final PendingResult pending = goAsync();
        new Thread(() -> {
            int code = 0;
            HttpURLConnection c = null;
            try {
                c = (HttpURLConnection) new URL(url).openConnection();
                c.setRequestMethod("POST");
                c.setConnectTimeout(10000);
                c.setReadTimeout(10000);
                c.setDoOutput(true);
                c.setRequestProperty("Content-Type", "application/json");
                c.setRequestProperty("x-rider-token", token);
                String body = accept ? "{}" : "{\"reason\":\"" + (offer ? "Declined" : "Rejected") + " from notification\"}";
                try (OutputStream os = c.getOutputStream()) {
                    os.write(body.getBytes(StandardCharsets.UTF_8));
                }
                code = c.getResponseCode();
            } catch (Exception e) {
                Log.w(RiderTrackingService.TAG, "order action failed", e);
            } finally {
                if (c != null) c.disconnect();
            }
            if (code >= 200 && code < 300) {
                confirm(app, nm, alarmId,
                    (accept ? "Accepted " : offer ? "Declined " : "Rejected ") + number,
                    accept ? "It's yours. Open the app for the address and navigation."
                        : offer ? "You won't be offered this order again." : "The kitchen will assign someone else.");
            } else if (offer && accept && code == 409) {
                confirm(app, nm, alarmId, "Missed " + number, "Another rider accepted it first.");
            } else {
                confirm(app, nm, alarmId, "Could not " + (accept ? "accept " : "reject ") + number,
                    "Open the app and try again" + (code > 0 ? " (error " + code + ")." : ". Check your internet."));
            }
            pending.finish();
        }).start();
    }

    private static void confirm(Context app, NotificationManager nm, int id, String title, String text) {
        if (nm == null) return;
        Intent open = new Intent(app, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        Notification n = new NotificationCompat.Builder(app, "bt_orders")
            .setSmallIcon(R.drawable.ic_tracking)
            .setContentTitle(title)
            .setContentText(text)
            .setAutoCancel(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setContentIntent(android.app.PendingIntent.getActivity(app, id, open,
                android.app.PendingIntent.FLAG_UPDATE_CURRENT | android.app.PendingIntent.FLAG_IMMUTABLE))
            .build();
        nm.notify(id, n);
    }
}
