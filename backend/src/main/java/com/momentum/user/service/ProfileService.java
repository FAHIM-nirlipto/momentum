package com.momentum.user.service;

import com.momentum.common.audit.AuditService;
import com.momentum.common.error.ApiException;
import com.momentum.user.api.ProfileDtos.DeleteAccountRequest;
import com.momentum.user.api.ProfileDtos.ProfileDto;
import com.momentum.user.api.ProfileDtos.UpdateProfileRequest;
import com.momentum.user.domain.User;
import com.momentum.user.domain.UserProfile;
import com.momentum.user.repository.UserProfileRepository;
import com.momentum.user.repository.UserRepository;
import com.momentum.user.repository.UserSettingsRepository;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** The caller's own profile, data export, record erasure and account deletion. */
@Service
public class ProfileService {

    private final UserRepository users;
    private final UserProfileRepository profiles;
    private final UserSettingsRepository settingsRepo;
    private final JdbcTemplate jdbc;
    private final PasswordEncoder encoder;
    private final AuditService audit;
    private final Clock clock;

    public ProfileService(UserRepository users, UserProfileRepository profiles, UserSettingsRepository settingsRepo,
                          JdbcTemplate jdbc, PasswordEncoder encoder, AuditService audit, Clock clock) {
        this.users = users;
        this.profiles = profiles;
        this.settingsRepo = settingsRepo;
        this.jdbc = jdbc;
        this.encoder = encoder;
        this.audit = audit;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public ProfileDto get(String userId) {
        User u = users.findById(userId).orElseThrow(() -> ApiException.notFound("User"));
        return toDto(u, profiles.findById(userId).orElseThrow(() -> ApiException.notFound("Profile")));
    }

    @Transactional
    public ProfileDto update(String userId, UpdateProfileRequest req) {
        UserProfile p = profiles.findById(userId).orElseThrow(() -> ApiException.notFound("Profile"));
        p.setDisplayName(req.displayName().trim());
        p.setBio(req.bio() == null || req.bio().isBlank() ? null : req.bio().trim());
        if (req.avatar() != null) {
            p.setAvatar(req.avatar());
        }
        p.setUpdatedAt(clock.instant());
        return toDto(users.findById(userId).orElseThrow(), p);
    }

    /** Everything we hold about the caller, as JSON. Private by construction: every query is scoped to userId. */
    @Transactional(readOnly = true)
    public Map<String, Object> exportData(String userId) {
        User u = users.findById(userId).orElseThrow();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("exportedAt", clock.instant());
        out.put("account", Map.of("id", u.getId(), "username", u.getUsername(), "email", u.getEmail(), "createdAt", u.getCreatedAt()));
        out.put("profile", get(userId));
        out.put("settings", SettingsService.toDto(settingsRepo.findById(userId).orElseThrow()));
        for (String table : PersonalData.TABLES) {
            if (table.equals("push_subscriptions")) {
                out.put(table, jdbc.queryForList("SELECT user_agent, created_at FROM push_subscriptions WHERE user_id = ?", userId));
            } else {
                out.put(table, jdbc.queryForList("SELECT * FROM " + table + " WHERE user_id = ?", userId).stream()
                        .map(ProfileService::clean).toList());
            }
        }
        out.put("groups", jdbc.queryForList("""
                SELECT g.name, m.role, m.share_focus, m.share_habits, m.share_learning, m.joined_at
                FROM group_members m JOIN accountability_groups g ON g.id = m.group_id WHERE m.user_id = ?""", userId));
        return out;
    }

    /** Erases every private record (goals, habits, focus, time, journal, coach chats...) but keeps the account. */
    @Transactional
    public void eraseRecords(String userId, DeleteAccountRequest req) {
        checkPassword(userId, req.password());
        for (String table : PersonalData.TABLES) {
            jdbc.update("DELETE FROM " + table + " WHERE user_id = ?", userId);
        }
        audit.record(userId, "RECORDS_ERASED", "USER", userId, null);
    }

    /** Permanently deletes the account and (via ON DELETE CASCADE) every row that belongs to it. */
    @Transactional
    public void deleteAccount(String userId, DeleteAccountRequest req) {
        checkPassword(userId, req.password());
        jdbc.update("DELETE FROM users WHERE id = ?", userId);
        audit.record(null, "ACCOUNT_DELETED", "USER", userId, null);
    }

    private void checkPassword(String userId, String password) {
        User u = users.findById(userId).orElseThrow();
        if (!encoder.matches(password, u.getPasswordHash())) {
            throw ApiException.validation("password", "is incorrect");
        }
    }

    private static Map<String, Object> clean(Map<String, Object> row) {
        Map<String, Object> out = new LinkedHashMap<>();
        row.forEach((k, v) -> out.put(k, v != null && v.getClass().getSimpleName().equals("PGobject") ? v.toString() : v));
        out.remove("user_id");
        return out;
    }

    static ProfileDto toDto(User u, UserProfile p) {
        List<String> roles = u.getRoles().stream().map(Enum::name).sorted().toList();
        return new ProfileDto(u.getId(), u.getUsername(), u.getEmail(), p.getDisplayName(), p.getBio(), p.getAvatar(), roles,
                u.isOnboarded(), u.getCreatedAt());
    }
}
