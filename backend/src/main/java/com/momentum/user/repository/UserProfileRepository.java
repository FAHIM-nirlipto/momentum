package com.momentum.user.repository;

import com.momentum.user.domain.UserProfile;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface UserProfileRepository extends JpaRepository<UserProfile, String> {

    List<UserProfile> findByUserIdIn(Collection<String> userIds);
}