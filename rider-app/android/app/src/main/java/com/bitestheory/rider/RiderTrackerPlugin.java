package com.bitestheory.rider;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.location.LocationManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/**
 * window.Capacitor.Plugins.RiderTracker, called by /rider (app/lib/riderNative.ts):
 *   start({ url, token, intervalSec }) → asks for location (+ notifications)
 *                                        and starts RiderTrackingService
 *   stop()                             → ends the shift's tracking
 *   status()                           → { running, lastFixAt, lastPingOkAt, lastError, lat?, lng? }
 *   openSettings()                     → this app's Android settings page
 */
@CapacitorPlugin(
    name = "RiderTracker",
    permissions = {
        @Permission(alias = "location", strings = {
            Manifest.permission.ACCESS_FINE_LOCATION,
            Manifest.permission.ACCESS_COARSE_LOCATION
        }),
        @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS })
    }
)
public class RiderTrackerPlugin extends Plugin {

    @PluginMethod
    public void start(PluginCall call) {
        String url = call.getString("url");
        String token = call.getString("token");
        if (url == null || token == null || url.isEmpty() || token.isEmpty()) {
            call.reject("url and token are required", "BAD_ARGS");
            return;
        }
        if (getPermissionState("location") != PermissionState.GRANTED) {
            requestPermissionForAlias("location", call, "afterLocationPermission");
            return;
        }
        afterLocationPermission(call);
    }

    @PermissionCallback
    private void afterLocationPermission(PluginCall call) {
        if (getPermissionState("location") != PermissionState.GRANTED) {
            call.reject("Location permission denied", "NOT_AUTHORIZED");
            return;
        }
        if (Build.VERSION.SDK_INT >= 33
            && getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "afterNotificationPermission");
            return;
        }
        launch(call);
    }

    @PermissionCallback
    private void afterNotificationPermission(PluginCall call) {
        // Tracking works without it; only the alerts would be silent.
        launch(call);
    }

    private void launch(PluginCall call) {
        Context ctx = getContext();
        LocationManager lm = (LocationManager) ctx.getSystemService(Context.LOCATION_SERVICE);
        boolean on = lm != null && (lm.isProviderEnabled(LocationManager.GPS_PROVIDER)
            || lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER));
        if (!on) {
            call.reject("Location is turned off on the phone", "LOCATION_OFF");
            return;
        }
        Intent i = new Intent(ctx, RiderTrackingService.class);
        i.putExtra(RiderTrackingService.EXTRA_URL, call.getString("url"));
        i.putExtra(RiderTrackingService.EXTRA_TOKEN, call.getString("token"));
        Integer sec = call.getInt("intervalSec", 15);
        i.putExtra(RiderTrackingService.EXTRA_INTERVAL, (sec == null ? 15 : sec) * 1000L);
        try {
            ContextCompat.startForegroundService(ctx, i);
        } catch (Exception e) {
            call.reject("Could not start location sharing: " + e.getMessage(), "START_FAILED");
            return;
        }
        call.resolve(snapshot());
    }

    @PluginMethod
    public void stop(PluginCall call) {
        Context ctx = getContext();
        ctx.getSharedPreferences(RiderTrackingService.PREFS, Context.MODE_PRIVATE).edit().clear().apply();
        ctx.stopService(new Intent(ctx, RiderTrackingService.class));
        call.resolve();
    }

    @PluginMethod
    public void status(PluginCall call) {
        call.resolve(snapshot());
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
            Uri.fromParts("package", getContext().getPackageName(), null));
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
        call.resolve();
    }

    private JSObject snapshot() {
        JSObject o = new JSObject();
        o.put("running", RiderTrackingService.running);
        o.put("lastFixAt", RiderTrackingService.lastFixAt);
        o.put("lastPingOkAt", RiderTrackingService.lastPingOkAt);
        o.put("lastError", RiderTrackingService.lastError);
        if (!Double.isNaN(RiderTrackingService.lastLat)) {
            o.put("lat", RiderTrackingService.lastLat);
            o.put("lng", RiderTrackingService.lastLng);
        }
        return o;
    }
}
