package com.bitestheory.rider;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.location.Location;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.util.Log;

import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;

import com.google.android.gms.location.FusedLocationProviderClient;
import com.google.android.gms.location.LocationCallback;
import com.google.android.gms.location.LocationRequest;
import com.google.android.gms.location.LocationResult;
import com.google.android.gms.location.LocationServices;
import com.google.android.gms.location.Priority;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * On-duty tracking for Bites Theory riders.
 *
 * Runs as a location foreground service from the moment the rider goes online
 * (or has a delivery) until they go offline with nothing left to deliver, or
 * log out. It does not depend on the app screen: swiping the app away, locking
 * the phone or opening Maps leaves it running ("stopWithTask=false").
 *
 * Every ping goes straight to the backend over native HTTP. The backend's reply
 * lists the rider's active orders and shift; a new order makes the phone ring
 * (even with the app closed), and "offline + nothing active" stops the service.
 */
public class RiderTrackingService extends Service {

    static final String TAG = "RiderTracker";
    static final String PREFS = "bt_rider_tracker";
    static final String EXTRA_URL = "url";
    static final String EXTRA_TOKEN = "token";
    static final String EXTRA_INTERVAL = "intervalMs";

    private static final String CH_TRACKING = "bt_tracking";
    private static final String CH_ORDERS = "bt_orders";
    /** alarm sound + repeat; a new id because a channel's sound can't change later */
    static final String CH_ALARM = "bt_order_alarm_v1";
    /** order alarms use NOTIF_ALARM_BASE + order id, so each can be cancelled */
    static final int NOTIF_ALARM_BASE = 50000;
    /** ring again every 90 s, at most 6 times (about 9 minutes), until answered */
    private static final long ALARM_REPEAT_MS = 90_000;
    private static final int ALARM_MAX_RINGS = 6;
    private static final int NOTIF_TRACKING = 4101;
    private static final int NOTIF_SESSION = 4103;

    /** read by the plugin's status() */
    static volatile boolean running = false;
    static volatile long lastFixAt = 0;
    static volatile long lastPingOkAt = 0;
    static volatile String lastError = null;
    static volatile double lastLat = Double.NaN;
    static volatile double lastLng = Double.NaN;

    private FusedLocationProviderClient fused;
    private LocationCallback callback;
    private final ExecutorService net = Executors.newSingleThreadExecutor();
    private final Handler main = new Handler(Looper.getMainLooper());

    private String url;
    private String token;
    private long intervalMs = 15000;
    private long lastPingAt = 0;
    private volatile boolean pinging = false;
    private Location lastLocation;
    /** order id → [times rung, last rung at] while it waits for Accept/Reject */
    private final Map<Long, long[]> alarms = new HashMap<>();

    private final Runnable heartbeat = new Runnable() {
        @Override public void run() {
            // A parked rider gets few GPS fixes; still check in so new orders ring.
            if (lastLocation != null && System.currentTimeMillis() - lastPingAt >= intervalMs) {
                ping(lastLocation);
            }
            main.postDelayed(this, intervalMs);
        }
    };

    @Nullable @Override
    public IBinder onBind(Intent intent) { return null; }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        if (intent != null && intent.hasExtra(EXTRA_URL)) {
            url = intent.getStringExtra(EXTRA_URL);
            token = intent.getStringExtra(EXTRA_TOKEN);
            intervalMs = Math.max(5000, intent.getLongExtra(EXTRA_INTERVAL, 15000));
            prefs.edit()
                .putString(EXTRA_URL, url)
                .putString(EXTRA_TOKEN, token)
                .putLong(EXTRA_INTERVAL, intervalMs)
                .apply();
        } else {
            // Restarted by Android after the process was killed.
            url = prefs.getString(EXTRA_URL, null);
            token = prefs.getString(EXTRA_TOKEN, null);
            intervalMs = prefs.getLong(EXTRA_INTERVAL, 15000);
        }
        if (url == null || token == null) {
            stopSelf();
            return START_NOT_STICKY;
        }

        createChannels();
        try {
            int type = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                ? ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION : 0;
            ServiceCompat.startForeground(this, NOTIF_TRACKING, trackingNotification(), type);
        } catch (Exception e) {
            // Android refuses a location service started from the background
            // (e.g. after a reboot). The rider opening the app starts it again.
            Log.w(TAG, "startForeground refused", e);
            lastError = "START_REFUSED";
            running = false;
            stopSelf();
            return START_NOT_STICKY;
        }

        running = true;
        lastError = null;
        startLocationUpdates();
        main.removeCallbacks(heartbeat);
        main.postDelayed(heartbeat, intervalMs);
        return START_STICKY;
    }

    private void startLocationUpdates() {
        if (fused == null) fused = LocationServices.getFusedLocationProviderClient(this);
        if (callback != null) fused.removeLocationUpdates(callback);
        LocationRequest req = new LocationRequest.Builder(Priority.PRIORITY_HIGH_ACCURACY, intervalMs)
            .setMinUpdateIntervalMillis(Math.max(3000, intervalMs / 3))
            .build();
        callback = new LocationCallback() {
            @Override public void onLocationResult(LocationResult result) {
                Location loc = result.getLastLocation();
                if (loc == null) return;
                lastLocation = loc;
                lastLat = loc.getLatitude();
                lastLng = loc.getLongitude();
                lastFixAt = System.currentTimeMillis();
                if (lastFixAt - lastPingAt >= intervalMs) ping(loc);
            }
        };
        try {
            fused.requestLocationUpdates(req, callback, Looper.getMainLooper());
        } catch (SecurityException e) {
            Log.w(TAG, "location permission missing", e);
            lastError = "NOT_AUTHORIZED";
            stopTracking();
        }
    }

    private void ping(final Location loc) {
        if (pinging) return;
        pinging = true;
        lastPingAt = System.currentTimeMillis();
        final String u = url, t = token;
        net.execute(() -> {
            HttpURLConnection c = null;
            try {
                JSONObject body = new JSONObject();
                body.put("lat", loc.getLatitude());
                body.put("lng", loc.getLongitude());
                c = (HttpURLConnection) new URL(u).openConnection();
                c.setRequestMethod("POST");
                c.setConnectTimeout(10000);
                c.setReadTimeout(10000);
                c.setDoOutput(true);
                c.setRequestProperty("Content-Type", "application/json");
                c.setRequestProperty("x-rider-token", t);
                try (OutputStream os = c.getOutputStream()) {
                    os.write(body.toString().getBytes(StandardCharsets.UTF_8));
                }
                int code = c.getResponseCode();
                if (code == 401) {
                    main.post(this::sessionExpired);
                    return;
                }
                if (code >= 200 && code < 300) {
                    lastPingOkAt = System.currentTimeMillis();
                    lastError = null;
                    String text = read(c.getInputStream());
                    final JSONObject reply = text.isEmpty() ? new JSONObject() : new JSONObject(text);
                    main.post(() -> handleReply(reply));
                } else {
                    lastError = "HTTP_" + code;
                }
            } catch (Exception e) {
                lastError = "NETWORK";
                Log.w(TAG, "ping failed", e);
            } finally {
                if (c != null) c.disconnect();
                pinging = false;
            }
        });
    }

    private void handleReply(JSONObject reply) {
        JSONArray orders = reply.optJSONArray("activeOrders");
        String shift = reply.optString("shiftStatus", "online");
        Set<Long> waiting = new HashSet<>();
        int active = 0;
        long now = System.currentTimeMillis();
        if (orders != null) {
            for (int i = 0; i < orders.length(); i++) {
                JSONObject o = orders.optJSONObject(i);
                if (o == null) continue;
                active++;
                // Older backend (no "accepted" field): treat as answered, never ring forever.
                if (o.optBoolean("accepted", true)) continue;
                long id = o.optLong("id");
                waiting.add(id);
                long[] a = alarms.get(id);
                if (a == null || (a[0] < ALARM_MAX_RINGS && now - a[1] >= ALARM_REPEAT_MS)) {
                    orderAlarm(id, o.optString("orderNumber", "#" + id));
                    alarms.put(id, new long[] { a == null ? 1 : a[0] + 1, now });
                }
            }
        }
        // Answered, reassigned or cancelled: stop ringing for those.
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        for (Long id : new HashSet<>(alarms.keySet())) {
            if (!waiting.contains(id)) {
                alarms.remove(id);
                if (nm != null) nm.cancel(NOTIF_ALARM_BASE + (int) (id % 100000));
            }
        }

        // Offline and nothing left to deliver: the shift is over.
        if ("offline".equals(shift) && active == 0) stopTracking();
    }

    /** Alarm-style ring with Accept / Reject buttons, also on the lock screen. */
    private void orderAlarm(long orderId, String orderNumber) {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        Notification n = new NotificationCompat.Builder(this, CH_ALARM)
            .setSmallIcon(R.drawable.ic_tracking)
            .setContentTitle("New order " + orderNumber)
            .setContentText("Tap Accept to take it, or Reject so the kitchen can reassign.")
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM))
            .setVibrate(new long[] { 0, 800, 400, 800, 400, 800 })
            .setTimeoutAfter(80_000)
            .setAutoCancel(true)
            .setContentIntent(openApp())
            .addAction(0, "Accept", orderAction(OrderActionReceiver.ACCEPT, orderId, orderNumber))
            .addAction(0, "Reject", orderAction(OrderActionReceiver.REJECT, orderId, orderNumber))
            .build();
        n.flags |= Notification.FLAG_INSISTENT; // keep ringing until answered or it times out
        nm.notify(NOTIF_ALARM_BASE + (int) (orderId % 100000), n);
    }

    private PendingIntent orderAction(String action, long orderId, String orderNumber) {
        Intent i = new Intent(this, OrderActionReceiver.class);
        i.setAction(action);
        i.putExtra(OrderActionReceiver.EXTRA_ORDER_ID, orderId);
        i.putExtra(OrderActionReceiver.EXTRA_ORDER_NUMBER, orderNumber);
        int req = (int) (orderId % 100000) * 2 + (OrderActionReceiver.ACCEPT.equals(action) ? 0 : 1);
        return PendingIntent.getBroadcast(this, req, i,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private void sessionExpired() {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        Notification n = new NotificationCompat.Builder(this, CH_ORDERS)
            .setSmallIcon(R.drawable.ic_tracking)
            .setContentTitle("Location sharing stopped")
            .setContentText("Your login expired. Open Bites Theory Rider and log in again.")
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(openApp())
            .build();
        if (nm != null) nm.notify(NOTIF_SESSION, n);
        lastError = "SESSION_EXPIRED";
        stopTracking();
    }

    private void stopTracking() {
        getSharedPreferences(PREFS, MODE_PRIVATE).edit().clear().apply();
        stopSelf();
    }

    private Notification trackingNotification() {
        return new NotificationCompat.Builder(this, CH_TRACKING)
            .setSmallIcon(R.drawable.ic_tracking)
            .setContentTitle("Bites Theory Rider · on duty")
            .setContentText("Sharing your location while you are online or delivering.")
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .setContentIntent(openApp())
            .build();
    }

    private PendingIntent openApp() {
        Intent i = new Intent(this, MainActivity.class);
        i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(this, 0, i,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private void createChannels() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        NotificationChannel tracking = new NotificationChannel(
            CH_TRACKING, "On duty location sharing", NotificationManager.IMPORTANCE_LOW);
        tracking.setDescription("Shown while your location is shared during your shift.");
        nm.createNotificationChannel(tracking);
        NotificationChannel orders = new NotificationChannel(
            CH_ORDERS, "Rider messages", NotificationManager.IMPORTANCE_HIGH);
        orders.setDescription("Login and order updates.");
        orders.enableVibration(true);
        nm.createNotificationChannel(orders);
        NotificationChannel alarm = new NotificationChannel(
            CH_ALARM, "New order alarm", NotificationManager.IMPORTANCE_HIGH);
        alarm.setDescription("Rings like an alarm when an order is assigned to you, until you accept or reject it.");
        Uri sound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
        if (sound == null) sound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
        alarm.setSound(sound, new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build());
        alarm.enableVibration(true);
        alarm.setVibrationPattern(new long[] { 0, 800, 400, 800, 400, 800 });
        alarm.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(alarm);
    }

    private static String read(InputStream in) throws java.io.IOException {
        if (in == null) return "";
        try (InputStream s = in; ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[4096];
            int n;
            while ((n = s.read(buf)) > 0) out.write(buf, 0, n);
            return out.toString("UTF-8");
        }
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        // The rider swiped the app away: keep sharing location (on purpose).
        super.onTaskRemoved(rootIntent);
    }

    @Override
    public void onDestroy() {
        running = false;
        main.removeCallbacks(heartbeat);
        if (fused != null && callback != null) fused.removeLocationUpdates(callback);
        net.shutdownNow();
        super.onDestroy();
    }
}
