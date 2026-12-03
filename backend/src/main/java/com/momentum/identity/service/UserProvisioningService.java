package com.momentum.identity.service;

import com.momentum.common.error.ApiException;
import com.momentum.notification.domain.NotificationPreference;
import com.momentum.notification.repository.NotificationPreferenceRepository;
import com.momentum.user.domain.Role;
import com.momentum.user.domain.User;
import com.momentum.user.domain.UserProfile;
import com.momentum.user.domain.UserSettings;
import com.momentum.user.repository.UserProfileRepository;
import com.momentum.user.repository.UserRepository;
import com.momentum.user.repository.UserSettingsRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.Locale;
import java.util.Set;

/** Creates a user with profile, settings and notification preferences in one transaction. */
@Service
public class UserProvisioningService {

    private final UserRepository users;
    private final UserProfileRepository profiles;
    private final UserSettingsRepository settings;
    private final NotificationPreferenceRepository prefs;
    private final PasswordEncoder encoder;
    private final Clock clock;

    public UserProvisioningService(UserRepository users, UserProfileRepository profiles, UserSettingsRepository settings,
                                   NotificationPreferenceRepository prefs, PasswordEncoder encoder, Clock clock) {
        this.users = users;
        this.profiles = profiles;
        this.settings = settings;
        this.prefs = prefs;
        this.encoder = encoder;
        this.clock = clock;
    }

    public static String normalizeEmail(String email) {
        return email == null ? "" : email.trim().toLowerCase(Locale.ROOT);
    }

    /** Returns a valid IANA zone id, falling back to UTC for unknown/blank input. */
    public static String safeZone(String timezone) {
        if (timezone == null || timezone.isBlank()) {
            return "UTC";
        }
        try {
            return ZoneId.of(timezone.trim()).getId();
        } catch (RuntimeException e) {
            return "UTC";
        }
    }

    @Transactional
    public User create(String email, String username, String displayName, String rawPassword, String timezone, Set<Role> extraRoles) {
        String uname = username.trim().toLowerCase(Locale.ROOT);
        String norm = normalizeEmail(email);
        if (users.existsByUsername(uname)) {
            throw ApiException.validation("username", "is already taken");
        }
        if (users.existsByEmailNormalized(norm)) {
            throw ApiException.validation("email", "is already registered");
        }
        Instant now = clock.instant();
        User u = new User();
        u.setUsername(uname);
        u.setEmail(email.trim());
        u.setEmailNormalized(norm);
        u.setPasswordHash(encoder.encode(rawPassword));
        u.setCreatedAt(now);
        u.setUpdatedAt(now);
        u.getRoles().add(Role.USER);
        u.getRoles().addAll(extraRoles);
        users.save(u);

        UserProfile p = new UserProfile();
        p.setUserId(u.getId());
        p.setDisplayName(displayName.trim());
        p.setCreatedAt(now);
        p.setUpdatedAt(now);
        profiles.save(p);

        UserSettings s = new UserSettings();
        s.setUserId(u.getId());
        s.setTimezone(safeZone(timezone));
        s.setUpdatedAt(now);
        settings.save(s);

        NotificationPreference np = new NotificationPreference();
        np.setUserId(u.getId());
        np.setUpdatedAt(now);
        prefs.save(np);
        return u;
    }
}