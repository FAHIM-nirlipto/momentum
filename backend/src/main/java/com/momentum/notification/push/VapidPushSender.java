package com.momentum.notification.push;

import com.momentum.config.AppProperties;
import com.momentum.notification.domain.PushSubscription;
import lombok.extern.slf4j.Slf4j;
import nl.martijndwars.webpush.PushService;
import org.bouncycastle.jce.provider.BouncyCastleProvider;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.security.Security;

/**
 * Web Push sender using VAPID (RFC 8292) and aes128gcm payload encryption (RFC 8291) via the web-push library.
 * Disabled (every send returns DISABLED) unless app.push.vapid-public-key / vapid-private-key are configured.
 */
@Slf4j
@Component
public class VapidPushSender implements PushSender {

    private final PushService service;

    public VapidPushSender(AppProperties props) {
        PushService s = null;
        if (props.getPush().isConfigured()) {
            try {
                if (Security.getProvider(BouncyCastleProvider.PROVIDER_NAME) == null) {
                    Security.addProvider(new BouncyCastleProvider());
                }
                s = new PushService(props.getPush().getVapidPublicKey().trim(), props.getPush().getVapidPrivateKey().trim(),
                        props.getPush().getSubject());
            } catch (Exception e) {
                log.error("Web Push disabled: the VAPID keys could not be loaded ({})", e.getClass().getSimpleName());
            }
        }
        this.service = s;
    }

    @Override
    public boolean enabled() {
        return service != null;
    }

    @Override
    public Outcome send(PushSubscription sub, String jsonPayload) {
        if (service == null) {
            return Outcome.DISABLED;
        }
        try {
            var n = new nl.martijndwars.webpush.Notification(sub.getEndpoint(), sub.getP256dh(), sub.getAuthKey(),
                    jsonPayload.getBytes(StandardCharsets.UTF_8));
            int status = service.send(n).getStatusLine().getStatusCode();
            if (status == 404 || status == 410) {
                return Outcome.GONE;
            }
            return status >= 200 && status < 300 ? Outcome.SENT : Outcome.FAILED;
        } catch (Exception e) {
            if (e instanceof InterruptedException) {
                Thread.currentThread().interrupt();
            }
            log.debug("Web Push delivery failed: {}", e.getClass().getSimpleName());
            return Outcome.FAILED;
        }
    }
}
