package com.bitestheory.rider;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Our own plugin (on-duty location sharing); must be added before super.onCreate.
        registerPlugin(RiderTrackerPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
