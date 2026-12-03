package com.momentum.user.api;

import com.momentum.common.ApiResponse;
import com.momentum.security.CurrentUser;
import com.momentum.user.api.ProfileDtos.DeleteAccountRequest;
import com.momentum.user.api.ProfileDtos.ProfileDto;
import com.momentum.user.api.ProfileDtos.UpdateProfileRequest;
import com.momentum.user.api.SettingsDtos.SettingsDto;
import com.momentum.user.service.ProfileService;
import com.momentum.user.service.SettingsService;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/** The caller's own profile, settings and privacy controls. No endpoint reads another user's private data. */
@RestController
@RequestMapping("/api/v1/users/me")
public class UserController {

    private final ProfileService profiles;
    private final SettingsService settings;

    public UserController(ProfileService profiles, SettingsService settings) {
        this.profiles = profiles;
        this.settings = settings;
    }

    @GetMapping("/profile")
    public ApiResponse<ProfileDto> profile() {
        return ApiResponse.of(profiles.get(CurrentUser.requireId()));
    }

    @PutMapping("/profile")
    public ApiResponse<ProfileDto> updateProfile(@Valid @RequestBody UpdateProfileRequest req) {
        return ApiResponse.of(profiles.update(CurrentUser.requireId(), req));
    }

    @GetMapping("/settings")
    public ApiResponse<SettingsDto> settings() {
        return ApiResponse.of(settings.get(CurrentUser.requireId()));
    }

    @PutMapping("/settings")
    public ApiResponse<SettingsDto> updateSettings(@Valid @RequestBody SettingsDto req) {
        return ApiResponse.of(settings.update(CurrentUser.requireId(), req));
    }

    @GetMapping("/export")
    public ResponseEntity<Map<String, Object>> export() {
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"momentum-export.json\"")
                .header(HttpHeaders.CACHE_CONTROL, "no-store")
                .body(profiles.exportData(CurrentUser.requireId()));
    }

    @PostMapping("/erase-records")
    public ResponseEntity<Void> eraseRecords(@Valid @RequestBody DeleteAccountRequest req) {
        profiles.eraseRecords(CurrentUser.requireId(), req);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/delete-account")
    public ResponseEntity<Void> deleteAccount(@Valid @RequestBody DeleteAccountRequest req) {
        profiles.deleteAccount(CurrentUser.requireId(), req);
        return ResponseEntity.noContent().build();
    }
}
