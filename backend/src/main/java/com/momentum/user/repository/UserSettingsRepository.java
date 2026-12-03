package com.momentum.user.repository;

import com.momentum.user.domain.UserSettings;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface UserSettingsRepository extends JpaRepository<UserSettings, String> {

    List<UserSettings> findByUserIdIn(Collection<String> userIds);
}