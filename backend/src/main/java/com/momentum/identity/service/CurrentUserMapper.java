package com.momentum.identity.service;

import com.momentum.identity.api.AuthDtos.CurrentUserDto;
import com.momentum.user.domain.User;
import com.momentum.user.domain.UserProfile;
import com.momentum.user.repository.UserProfileRepository;
import com.momentum.user.service.SettingsService;
import org.springframework.stereotype.Component;

@Component
public class CurrentUserMapper {

    private final UserProfileRepository profiles;
    private final SettingsService settings;

    public CurrentUserMapper(UserProfileRepository profiles, SettingsService settings) {
        this.profiles = profiles;
        this.settings = settings;
    }

    public CurrentUserDto toDto(User u) {
        UserProfile p = profiles.findById(u.getId()).orElse(null);
        return new CurrentUserDto(u.getId(), u.getUsername(), p == null ? u.getUsername() : p.getDisplayName(),
                u.getEmail(), u.isEmailVerified(), u.getRoles().stream().map(Enum::name).sorted().toList(), u.isOnboarded(),
                settings.get(u.getId()));
    }
}
