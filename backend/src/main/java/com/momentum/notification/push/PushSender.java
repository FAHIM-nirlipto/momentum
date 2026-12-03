package com.momentum.notification.push;

import com.momentum.notification.domain.PushSubscription;

/** Delivers one Web Push message to one browser subscription. */
public interface PushSender {

    enum Outcome { SENT, GONE, FAILED, DISABLED }

    boolean enabled();

    /** {@code GONE} means the browser unsubscribed (HTTP 404/410) and the subscription should be deleted. */
    Outcome send(PushSubscription subscription, String jsonPayload);
}
